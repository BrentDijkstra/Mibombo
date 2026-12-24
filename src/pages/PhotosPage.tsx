import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { doc, increment, setDoc, updateDoc } from 'firebase/firestore';
import {
  Images,
  FolderPlus,
  Upload,
  Camera,
  ImagePlus,
  Download,
  Trash2,
  ArrowLeft,
  X,
  Film,
  Play,
  ExternalLink,
  Link2,
  Video,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  clearDriveAccessToken,
  db,
  ensureDriveAccessToken,
  handleFirestoreError,
  makeSafeId,
  OperationType,
} from '../lib/firebase';
import { addPhotoToAlbum, addVideoToAlbum, moveToTrashAndDelete } from '../lib/db';
import {
  captureVideoMeta,
  DriveAuthError,
  formatFileSize,
  uploadVideoToGoogleDrive,
} from '../lib/googleDrive';
import { ASSETS } from '../lib/constants';
import {
  compressImageFile,
  formatRelativeDutch,
  getVideoProviderLabel,
  isSafeHttpUrl,
  parseVideoEmbed,
  safeImageSrc,
} from '../lib/helpers';
import { CommentsSection } from '../components/CommentsSection';
import { ConfirmModal, EmptyState, ModalShell, PageHeader } from '../components/UI';
import type { Album, Photo } from '../types';

export function PhotosPage() {
  const {
    user,
    currentMember,
    albums,
    photos,
    isAdmin,
    siteConfig,
    selectedTargetId,
    clearSelectedTarget,
    toast,
  } = useApp();

  const [activeAlbumId, setActiveAlbumId] = useState<string>('');
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<'photo' | 'video'>('photo');
  const [lightboxPhoto, setLightboxPhoto] = useState<Photo | null>(null);
  const [deletePhotoTarget, setDeletePhotoTarget] = useState<Photo | null>(null);
  const [deleteAlbumTarget, setDeleteAlbumTarget] = useState<Album | null>(null);

  const [albumTitle, setAlbumTitle] = useState('');
  const [albumDesc, setAlbumDesc] = useState('');

  // Upload state (photo or direct video / optional link)
  const [caption, setCaption] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [showLinkOption, setShowLinkOption] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [durationLabel, setDurationLabel] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadLoadedBytes, setUploadLoadedBytes] = useState<number>(0);
  const [uploadStatusText, setUploadStatusText] = useState<string>('');
  const uploadAbortRef = useRef<AbortController | null>(null);

  const displayName = currentMember?.displayName || currentMember?.name || user?.displayName || 'Lid';

  const parsedVideo = useMemo(() => parseVideoEmbed(videoUrlInput), [videoUrlInput]);

  useEffect(() => {
    if (selectedTargetId && albums.some((a) => a.id === selectedTargetId)) {
      setActiveAlbumId(selectedTargetId);
      clearSelectedTarget();
    }
  }, [selectedTargetId, albums, clearSelectedTarget]);

  // Clean up object URLs so iOS Safari stays fast
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    };
  }, [videoPreviewUrl]);

  // Lock body scroll & close lightbox on Escape
  useEffect(() => {
    if (!lightboxPhoto) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [lightboxPhoto]);

  const handleSaveToPhotos = async (photo: Photo) => {
    const src = safeImageSrc(photo.imageUrl);
    if (!src) return;
    const filename = `mibombo-foto-${photo.id}.jpg`;

    // On iOS Safari / Android Chrome, Web Share API with a File lets the user tap
    // "Bewaar afbeelding" directly into their native Foto's-app instead of Bestanden.
    try {
      const response = await fetch(src);
      const blob = await response.blob();
      const mimeType = blob.type || 'image/jpeg';
      const file = new File([blob], filename, { type: mimeType });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] }) &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({ files: [file], title: photo.caption || 'Mibombo Connect' });
        return;
      }

      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      toast('Foto gedownload.', 'success');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      toast('Opslaan mislukt. Houd de foto eventueel even ingedrukt om hem in Foto’s te bewaren.', 'info');
    }
  };

  const activeAlbum = useMemo(
    () => albums.find((a) => a.id === activeAlbumId) || null,
    [albums, activeAlbumId],
  );

  const albumPhotos = useMemo(
    () => photos.filter((p) => p.albumId === activeAlbumId),
    [photos, activeAlbumId],
  );

  const albumCounts = useMemo(() => {
    const map: Record<string, { photos: number; videos: number }> = {};
    for (const p of photos) {
      if (!map[p.albumId]) map[p.albumId] = { photos: 0, videos: 0 };
      if (p.mediaType === 'video') {
        map[p.albumId].videos += 1;
      } else {
        map[p.albumId].photos += 1;
      }
    }
    return map;
  }, [photos]);

  const formatAlbumCount = (album: Album) => {
    const counts = albumCounts[album.id];
    const pCount = counts ? counts.photos : album.photoCount || 0;
    const vCount = counts ? counts.videos : 0;
    if (vCount > 0 && pCount > 0) {
      return `${pCount} foto’s · ${vCount} ${vCount === 1 ? 'filmpje' : 'filmpjes'}`;
    }
    if (vCount > 0) {
      return `${vCount} ${vCount === 1 ? 'filmpje' : 'filmpjes'}`;
    }
    return `${pCount} foto’s`;
  };

  const handleFilePicked = (file?: File | null) => {
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleVideoFilePicked = (file?: File | null) => {
    if (!file) return;
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setSelectedVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
    setVideoUrlInput('');
    setShowLinkOption(false);
  };

  const resetUploadModal = () => {
    if (uploadAbortRef.current) {
      uploadAbortRef.current.abort();
      uploadAbortRef.current = null;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    setSelectedFile(null);
    setPreviewUrl('');
    setSelectedVideoFile(null);
    setVideoPreviewUrl('');
    setCaption('');
    setVideoUrlInput('');
    setDurationLabel('');
    setShowLinkOption(false);
    setUploading(false);
    setUploadProgress(0);
    setUploadLoadedBytes(0);
    setUploadStatusText('');
    setUploadMode('photo');
    setUploadModalOpen(false);
  };

  const handleCreateAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin || !albumTitle.trim()) return;
    const id = makeSafeId('album');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'albums', id), {
        title: albumTitle.trim().slice(0, 120),
        description: albumDesc.trim().slice(0, 400),
        coverUrl: ASSETS.albumHangout,
        activityId: '',
        photoCount: 0,
        createdByUid: user.uid,
        createdByName: displayName,
        createdAt: now,
        updatedAt: now,
      });
      toast('Nieuw album aangemaakt.', 'success');
      setAlbumTitle('');
      setAlbumDesc('');
      setAlbumModalOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `albums/${id}`);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeAlbum) return;

    if (uploadMode === 'video') {
      // Direct file upload from phone -> Google Drive (no YouTube, supports 15+ min HD)
      if (selectedVideoFile) {
        setUploading(true);
        setUploadProgress(0);
        setUploadLoadedBytes(0);
        setUploadStatusText('Google Drive voorbereiden...');
        const controller = new AbortController();
        uploadAbortRef.current = controller;

        try {
          // Call FIRST inside user submit gesture so mobile Safari allows the popup if needed
          const accessToken = await ensureDriveAccessToken();

          setUploadStatusText('Voorbeeld maken...');
          const meta = await captureVideoMeta(selectedVideoFile);

          setUploadStatusText('Filmpje uploaden...');
          const uploaded = await uploadVideoToGoogleDrive({
            file: selectedVideoFile,
            accessToken,
            signal: controller.signal,
            onProgress: (pct, loaded) => {
              setUploadProgress(pct);
              setUploadLoadedBytes(loaded);
            },
          });

          setUploadStatusText('Toevoegen aan album...');
          await addVideoToAlbum({
            albumId: activeAlbum.id,
            videoUrl: uploaded.viewUrl,
            videoProvider: 'drive',
            thumbnailUrl: meta.thumbnailUrl,
            caption: caption.trim(),
            durationLabel: durationLabel.trim() || meta.durationLabel,
            uploadedByUid: user.uid,
            uploadedByName: displayName,
          });
          toast('Filmpje toegevoegd aan het album!', 'success');
          uploadAbortRef.current = null;
          resetUploadModal();
        } catch (err) {
          uploadAbortRef.current = null;
          if (err instanceof DOMException && err.name === 'AbortError') {
            toast('Upload geannuleerd.', 'info');
          } else if (err instanceof DriveAuthError) {
            clearDriveAccessToken();
            toast('Je Google Drive-koppeling was verlopen. Tik nogmaals op Filmpje plaatsen.', 'error');
          } else {
            const msg = err instanceof Error ? err.message : 'Uploaden mislukt.';
            if (msg.includes('popup-closed-by-user')) {
              toast('Toegang tot Google Drive is geannuleerd.', 'info');
            } else {
              toast(msg, 'error');
            }
          }
        } finally {
          setUploading(false);
          setUploadStatusText('');
        }
        return;
      }

      if (!parsedVideo) {
        toast('Kies een filmpje vanaf je telefoon of plak een geldige videolink.', 'error');
        return;
      }
      setUploading(true);
      try {
        await addVideoToAlbum({
          albumId: activeAlbum.id,
          videoUrl: parsedVideo.sourceUrl,
          videoProvider: parsedVideo.provider,
          thumbnailUrl: parsedVideo.thumbnailUrl,
          caption: caption.trim(),
          durationLabel: durationLabel.trim(),
          uploadedByUid: user.uid,
          uploadedByName: displayName,
        });
        toast('Filmpje toegevoegd aan het album.', 'success');
        resetUploadModal();
      } catch (err) {
        toast(err instanceof Error ? err.message : 'Toevoegen mislukt.', 'error');
      } finally {
        setUploading(false);
      }
      return;
    }

    if (!selectedFile) {
      toast('Kies eerst een foto of maak een foto met je camera.', 'error');
      return;
    }
    setUploading(true);
    try {
      const imageUrl = await compressImageFile(selectedFile, 960, 0.78);
      await addPhotoToAlbum({
        albumId: activeAlbum.id,
        imageUrl,
        caption: caption.trim(),
        uploadedByUid: user.uid,
        uploadedByName: displayName,
      });
      toast('Foto toegevoegd aan het album.', 'success');
      resetUploadModal();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Uploaden mislukt.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!deletePhotoTarget || !user) return;
    const isVideo = deletePhotoTarget.mediaType === 'video';
    await moveToTrashAndDelete({
      entityType: 'photos',
      collectionName: 'photos',
      originalId: deletePhotoTarget.id,
      label: deletePhotoTarget.caption || (isVideo ? 'Filmpje' : 'Foto'),
      data: {
        albumId: deletePhotoTarget.albumId,
        caption: deletePhotoTarget.caption || '',
        mediaType: deletePhotoTarget.mediaType || 'photo',
        videoUrl: deletePhotoTarget.videoUrl || '',
        uploadedByName: deletePhotoTarget.uploadedByName,
      },
      deletedByUid: user.uid,
      deletedByName: displayName,
      isAdmin,
    });
    try {
      await updateDoc(doc(db, 'albums', deletePhotoTarget.albumId), {
        photoCount: increment(-1),
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Ignore if album already deleted
    }
    setLightboxPhoto(null);
    setDeletePhotoTarget(null);
    toast(isVideo ? 'Filmpje verwijderd.' : 'Foto verwijderd.', 'success');
  };

  const handleDeleteAlbum = async () => {
    if (!deleteAlbumTarget || !user || !isAdmin) return;
    await moveToTrashAndDelete({
      entityType: 'albums',
      collectionName: 'albums',
      originalId: deleteAlbumTarget.id,
      label: deleteAlbumTarget.title,
      data: deleteAlbumTarget as unknown as Record<string, unknown>,
      deletedByUid: user.uid,
      deletedByName: displayName,
      isAdmin: true,
    });
    if (activeAlbumId === deleteAlbumTarget.id) setActiveAlbumId('');
    setDeleteAlbumTarget(null);
    toast('Album verwijderd.', 'success');
  };

  const lightboxIsVideo = lightboxPhoto?.mediaType === 'video';
  const lightboxParsedVideo = useMemo(
    () => (lightboxIsVideo ? parseVideoEmbed(lightboxPhoto?.videoUrl) : null),
    [lightboxIsVideo, lightboxPhoto?.videoUrl],
  );
  const lightboxExternalUrl =
    lightboxParsedVideo?.sourceUrl && isSafeHttpUrl(lightboxParsedVideo.sourceUrl)
      ? lightboxParsedVideo.sourceUrl
      : lightboxPhoto?.videoUrl && isSafeHttpUrl(lightboxPhoto.videoUrl)
        ? lightboxPhoto.videoUrl
        : '';

  return (
    <div className="space-y-4">
      <PageHeader
        title={activeAlbum ? activeAlbum.title : siteConfig.pageTitles?.photos || 'Fotoboek'}
        description={
          activeAlbum
            ? activeAlbum.description || `Album door ${activeAlbum.createdByName}`
            : siteConfig.pageDescriptions?.photos ||
              'Onze gezamenlijke albums, foto’s, lange filmpjes en reacties.'
        }
        action={
          activeAlbum ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveAlbumId('')}
                className="liquid-btn-ghost h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Albums</span>
              </button>
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="liquid-btn-primary h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Toevoegen</span>
              </button>
            </div>
          ) : isAdmin ? (
            <button
              type="button"
              onClick={() => setAlbumModalOpen(true)}
              className="liquid-btn-primary h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>Nieuw album</span>
            </button>
          ) : undefined
        }
      />

      {!activeAlbum ? (
        albums.length === 0 ? (
          <EmptyState
            icon={Images}
            title="Nog geen fotoalbums"
            description={
              isAdmin
                ? 'Maak het eerste album aan of stel een activiteit vast in de Activiteitenplanner.'
                : 'Alleen beheerders kunnen nieuwe albums aanmaken. Daarna kan iedereen foto’s en filmpjes toevoegen.'
            }
            actionLabel={isAdmin ? 'Eerste album aanmaken' : undefined}
            onAction={isAdmin ? () => setAlbumModalOpen(true) : undefined}
          />
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {albums.map((album) => {
              const cover = safeImageSrc(album.coverUrl) || ASSETS.albumHangout;
              return (
                <article
                  key={album.id}
                  className="glass-panel rounded-[24px] overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => setActiveAlbumId(album.id)}
                    className="relative aspect-[16/10] w-full overflow-hidden bg-[#0D1626] text-left cursor-pointer"
                  >
                    <img
                      src={cover}
                      alt={album.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#09101C]/88 via-[#09101C]/20 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                      <span className="text-lg font-semibold text-[#F2F6FA] truncate">
                        {album.title}
                      </span>
                      <span className="text-xs text-[#CFDCE9] whitespace-nowrap tabular-nums">
                        {formatAlbumCount(album)}
                      </span>
                    </div>
                  </button>
                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs text-[#98A9BE] truncate">
                        {album.description || `Door ${album.createdByName}`}
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeleteAlbumTarget(album)}
                          aria-label="Album verwijderen"
                          className="text-[#728499] hover:text-rose-300 transition-colors shrink-0 cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    <CommentsSection
                      entityType="album"
                      entityId={album.id}
                      label="Reacties op dit album"
                      placeholder="Schrijf een reactie bij dit album..."
                      notifyTitle={`Reactie in album ${album.title}`}
                      notifyPage="photos"
                      compact
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          {albumPhotos.length === 0 ? (
            <EmptyState
              icon={Upload}
              title="Dit album is nog leeg"
              description="Voeg een foto of filmpje direct toe vanaf je telefoon."
              actionLabel="Foto of filmpje toevoegen"
              onAction={() => setUploadModalOpen(true)}
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {albumPhotos.map((p) => {
                const isVideo = p.mediaType === 'video';
                const thumbSrc = safeImageSrc(p.imageUrl);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setLightboxPhoto(p)}
                    className="group relative aspect-square rounded-2xl overflow-hidden bg-[#0D1626] border border-white/[0.08] text-left cursor-pointer"
                  >
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={p.caption || (isVideo ? 'Filmpje' : 'Groepsfoto')}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0F1E34] to-[#08101C] px-2 text-center">
                        <span className="h-11 w-11 rounded-full bg-[#7FB3D5]/18 border border-[#7FB3D5]/35 flex items-center justify-center text-[#F2F6FA]">
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        </span>
                        <span className="text-[11px] font-medium text-[#B0C1D4] truncate max-w-full">
                          {getVideoProviderLabel(p.videoProvider)}
                        </span>
                      </div>
                    )}

                    {isVideo && thumbSrc && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#09101C]/28 group-hover:bg-[#09101C]/18 transition-colors">
                        <span className="h-11 w-11 rounded-full bg-[#09101C]/72 border border-white/25 backdrop-blur-sm flex items-center justify-center text-[#F2F6FA] shadow-lg">
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        </span>
                      </div>
                    )}

                    {isVideo && p.durationLabel && (
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md bg-[#09101C]/80 border border-white/15 text-[10.5px] font-medium text-[#F2F6FA] tabular-nums">
                        {p.durationLabel}
                      </span>
                    )}

                    {p.caption && (
                      <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-[#09101C]/90 to-transparent">
                        <p className="text-[11.5px] text-[#F2F6FA] truncate">{p.caption}</p>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div className="glass-panel rounded-[22px] p-4">
            <CommentsSection
              entityType="album"
              entityId={activeAlbum.id}
              label="Reacties op dit album"
              placeholder="Schrijf een reactie bij dit album..."
              notifyTitle={`Reactie in album ${activeAlbum.title}`}
              notifyPage="photos"
              defaultOpen
            />
          </div>
        </div>
      )}

      {/* New Album Modal (Admin only) */}
      <ModalShell
        open={albumModalOpen}
        title="Nieuw fotoalbum"
        subtitle="Alleen beheerders kunnen losse albums aanmaken."
        onClose={() => setAlbumModalOpen(false)}
      >
        <form onSubmit={handleCreateAlbum} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="alb-title" className="text-xs font-medium text-[#98A9BE]">
              Titel
            </label>
            <input
              id="alb-title"
              type="text"
              required
              maxLength={120}
              value={albumTitle}
              onChange={(e) => setAlbumTitle(e.target.value)}
              placeholder="Bijv. Weekendje weg"
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="alb-desc" className="text-xs font-medium text-[#98A9BE]">
              Beschrijving (optioneel)
            </label>
            <textarea
              id="alb-desc"
              rows={2}
              maxLength={400}
              value={albumDesc}
              onChange={(e) => setAlbumDesc(e.target.value)}
              className="glass-input w-full rounded-xl p-3 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAlbumModalOpen(false)}
              className="liquid-btn-ghost h-10 px-4 rounded-xl text-sm"
            >
              Annuleren
            </button>
            <button
              type="submit"
              className="liquid-btn-primary h-10 px-5 rounded-xl text-sm font-medium"
            >
              Album aanmaken
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Upload Photo or Add Long Video Modal */}
      <ModalShell
        open={uploadModalOpen}
        title={uploadMode === 'video' ? 'Filmpje toevoegen' : 'Foto toevoegen'}
        subtitle={
          uploadMode === 'video'
            ? 'Kies direct een filmpje vanaf je telefoon — kort of 15+ min.'
            : 'Kies uit je fotobibliotheek of maak direct een nieuwe foto.'
        }
        onClose={resetUploadModal}
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          {/* Clean 2-tab switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setUploadMode('photo')}
              className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                uploadMode === 'photo'
                  ? 'bg-[#7FB3D5]/22 text-[#F2F6FA] border border-[#7FB3D5]/35'
                  : 'text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Foto</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('video')}
              className={`h-9 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                uploadMode === 'video'
                  ? 'bg-[#7FB3D5]/22 text-[#F2F6FA] border border-[#7FB3D5]/35'
                  : 'text-[#98A9BE] hover:text-[#F2F6FA]'
              }`}
            >
              <Film className="h-3.5 w-3.5" />
              <span>Filmpje</span>
            </button>
          </div>

          {uploadMode === 'photo' ? (
            <>
              {/* Two clear mobile-first buttons linked directly via htmlFor to sr-only inputs */}
              <div className="grid grid-cols-2 gap-2.5">
                <label
                  htmlFor="photo-library-input"
                  className="glass-subtile hover:bg-white/[0.08] rounded-2xl p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                >
                  <ImagePlus className="h-6 w-6 text-[#7FB3D5]" />
                  <span className="text-xs font-medium text-[#F2F6FA]">Foto kiezen</span>
                  <input
                    id="photo-library-input"
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      handleFilePicked(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>

                <label
                  htmlFor="photo-camera-input"
                  className="glass-subtile hover:bg-white/[0.08] rounded-2xl p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                >
                  <Camera className="h-6 w-6 text-[#7FB3D5]" />
                  <span className="text-xs font-medium text-[#F2F6FA]">Foto maken</span>
                  <input
                    id="photo-camera-input"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => {
                      handleFilePicked(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {/* Live preview */}
              {previewUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#09101C]">
                  <img
                    src={previewUrl}
                    alt="Voorbeeld van gekozen foto"
                    className="w-full max-h-60 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(previewUrl);
                      setPreviewUrl('');
                      setSelectedFile(null);
                    }}
                    aria-label="Gekozen foto wissen"
                    className="absolute top-2 right-2 h-8 w-8 rounded-full bg-[#09101C]/80 border border-white/15 text-[#F2F6FA] flex items-center justify-center cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              {/* Primary UX: direct upload from phone, just like Foto */}
              <div className="grid grid-cols-2 gap-2.5">
                <label
                  htmlFor="video-library-input"
                  className={`glass-subtile hover:bg-white/[0.08] rounded-2xl p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors ${
                    uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                  }`}
                >
                  <Film className="h-6 w-6 text-[#7FB3D5]" />
                  <span className="text-xs font-medium text-[#F2F6FA]">Filmpje kiezen</span>
                  <input
                    id="video-library-input"
                    type="file"
                    accept="video/*"
                    disabled={uploading}
                    onChange={(e) => {
                      handleVideoFilePicked(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>

                <label
                  htmlFor="video-camera-input"
                  className={`glass-subtile hover:bg-white/[0.08] rounded-2xl p-4 flex flex-col items-center justify-center gap-2 text-center transition-colors ${
                    uploading ? 'opacity-50 pointer-events-none' : 'cursor-pointer'
                  }`}
                >
                  <Video className="h-6 w-6 text-[#7FB3D5]" />
                  <span className="text-xs font-medium text-[#F2F6FA]">Filmpje opnemen</span>
                  <input
                    id="video-camera-input"
                    type="file"
                    accept="video/*"
                    capture="environment"
                    disabled={uploading}
                    onChange={(e) => {
                      handleVideoFilePicked(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              {selectedVideoFile && videoPreviewUrl && (
                <div className="space-y-2">
                  <div className="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#09101C]">
                    <video
                      src={videoPreviewUrl}
                      controls
                      playsInline
                      preload="metadata"
                      className="w-full max-h-56 bg-black"
                    />
                    {!uploading && (
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(videoPreviewUrl);
                          setVideoPreviewUrl('');
                          setSelectedVideoFile(null);
                        }}
                        aria-label="Gekozen filmpje wissen"
                        className="absolute top-2 right-2 h-8 w-8 rounded-full bg-[#09101C]/80 border border-white/15 text-[#F2F6FA] flex items-center justify-center cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-[#98A9BE] px-1">
                    <span className="truncate">{selectedVideoFile.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {formatFileSize(selectedVideoFile.size)}
                    </span>
                  </div>
                </div>
              )}

              {uploading && selectedVideoFile && (
                <div className="glass-subtile rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#F2F6FA] font-medium truncate">
                      {uploadStatusText || 'Uploaden...'}
                    </span>
                    <span className="text-[#7FB3D5] tabular-nums shrink-0 font-medium">
                      {uploadProgress}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#7FB3D5] to-[#6FB5AE] transition-[width] duration-200"
                      style={{ width: `${Math.max(4, uploadProgress)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[#98A9BE] tabular-nums">
                    {formatFileSize(uploadLoadedBytes)} van {formatFileSize(selectedVideoFile.size)}{' '}
                    · houd dit scherm even open
                  </p>
                </div>
              )}

              {!selectedVideoFile && (
                <p className="text-[11.5px] text-[#899CB2] leading-relaxed px-0.5">
                  Filmpjes worden automatisch bewaard in je eigen <em>Mibombo Connect</em>-map op
                  Google Drive (15 GB gratis) zodat je nooit een limiet krijgt en iedereen hem
                  direct kan bekijken.
                </p>
              )}

              {/* Subtle collapsible link-paste fallback */}
              <div className="pt-0.5">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => setShowLinkOption((v) => !v)}
                  className="text-[11.5px] text-[#7FB3D5] hover:text-[#B8D4E6] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Of plak een videolink (YouTube, Drive, Vimeo)</span>
                  {showLinkOption ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {showLinkOption && (
                <div className="space-y-2.5 pt-1">
                  <div className="space-y-1">
                    <label htmlFor="video-url-input" className="text-xs font-medium text-[#98A9BE]">
                      Videolink
                    </label>
                    <input
                      id="video-url-input"
                      type="url"
                      inputMode="url"
                      maxLength={1000}
                      value={videoUrlInput}
                      onChange={(e) => {
                        setVideoUrlInput(e.target.value);
                        if (selectedVideoFile && videoPreviewUrl) {
                          URL.revokeObjectURL(videoPreviewUrl);
                          setVideoPreviewUrl('');
                          setSelectedVideoFile(null);
                        }
                      }}
                      placeholder="https://youtu.be/... of drive.google.com/..."
                      className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
                    />
                    {videoUrlInput.trim() && !parsedVideo && (
                      <p className="text-[11.5px] text-amber-300/90 pt-0.5">
                        Plak een geldige link van YouTube, Google Drive, Vimeo of een directe .mp4-link.
                      </p>
                    )}
                  </div>

                  {parsedVideo && (
                    <div className="rounded-2xl overflow-hidden border border-white/[0.1] bg-[#09101C]">
                      {parsedVideo.thumbnailUrl ? (
                        <div className="relative aspect-video">
                          <img
                            src={parsedVideo.thumbnailUrl}
                            alt="Voorbeeld van filmpje"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-[#09101C]/25 flex items-center justify-center">
                            <span className="h-12 w-12 rounded-full bg-[#09101C]/75 border border-white/25 flex items-center justify-center text-[#F2F6FA]">
                              <Play className="h-5 w-5 fill-current ml-0.5" />
                            </span>
                          </div>
                        </div>
                      ) : parsedVideo.provider === 'direct' ? (
                        <video
                          src={parsedVideo.embedUrl}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full aspect-video bg-black"
                        />
                      ) : (
                        <div className="p-3.5 flex items-center gap-2.5 text-xs text-[#CFDCE9]">
                          <Film className="h-4 w-4 text-[#7FB3D5] shrink-0" />
                          <span>
                            Geldige {getVideoProviderLabel(parsedVideo.provider)}-link herkend.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="photo-caption" className="text-xs font-medium text-[#98A9BE]">
              Bijschrift (optioneel)
            </label>
            <input
              id="photo-caption"
              type="text"
              maxLength={240}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={
                uploadMode === 'video' ? 'Bijv. Aftermovie weekendje weg...' : 'Leuke herinnering...'
              }
              className="glass-input w-full h-11 rounded-xl px-3.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={resetUploadModal}
              className="liquid-btn-ghost h-10 px-4 rounded-xl text-sm"
            >
              Annuleren
            </button>
            <button
              type="submit"
              disabled={
                uploading ||
                (uploadMode === 'photo' ? !selectedFile : !selectedVideoFile && !parsedVideo)
              }
              className="liquid-btn-primary h-10 px-5 rounded-xl text-sm font-medium disabled:opacity-50"
            >
              {uploading
                ? uploadMode === 'video' && selectedVideoFile
                  ? `Uploaden (${uploadProgress}%)`
                  : 'Bezig...'
                : uploadMode === 'video'
                  ? 'Filmpje plaatsen'
                  : 'Plaatsen'}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Lightbox with inline video player or photo + comments (portaled to body so it never clips) */}
      {lightboxPhoto && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[70] bg-[#060B14]/94 backdrop-blur-xl overflow-y-auto overscroll-contain p-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 animate-backdrop-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="max-w-2xl mx-auto space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Sluiten"
                className="h-10 w-10 rounded-full bg-white/[0.08] border border-white/[0.12] text-[#F2F6FA] flex items-center justify-center hover:bg-white/[0.14] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {lightboxIsVideo ? (
              <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-white/[0.1]">
                {lightboxParsedVideo?.provider === 'direct' ? (
                  <video
                    src={lightboxParsedVideo.embedUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full bg-black"
                  />
                ) : lightboxParsedVideo ? (
                  <iframe
                    src={lightboxParsedVideo.embedUrl}
                    title={lightboxPhoto.caption || 'Groepsfilmpje'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-[#98A9BE]">
                    <Film className="h-8 w-8 text-[#7FB3D5]" />
                    <p>Dit filmpje kan niet direct worden ingesloten. Open hem via de knop hieronder.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex justify-center">
                <img
                  src={safeImageSrc(lightboxPhoto.imageUrl)}
                  alt={lightboxPhoto.caption || 'Groepsfoto'}
                  referrerPolicy="no-referrer"
                  className="max-h-[62dvh] w-auto max-w-full rounded-2xl object-contain"
                />
              </div>
            )}

            <div className="glass-panel rounded-[22px] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium text-[#F2F6FA]">
                    {lightboxPhoto.caption || 'Zonder bijschrift'}
                  </p>
                  <p className="text-xs text-[#98A9BE]">
                    Door {lightboxPhoto.uploadedByName} ·{' '}
                    {formatRelativeDutch(lightboxPhoto.createdAt)}
                    {lightboxIsVideo && lightboxPhoto.durationLabel
                      ? ` · ${lightboxPhoto.durationLabel}`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {lightboxIsVideo ? (
                    lightboxExternalUrl && (
                      <a
                        href={lightboxExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="liquid-btn-ghost h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-[#7FB3D5]" />
                        <span>Open in {getVideoProviderLabel(lightboxPhoto.videoProvider)}</span>
                      </a>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSaveToPhotos(lightboxPhoto)}
                      className="liquid-btn-ghost h-9 px-3 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5 text-[#7FB3D5]" />
                      <span>Bewaar in Foto’s</span>
                    </button>
                  )}
                  {(isAdmin || lightboxPhoto.uploadedByUid === user?.uid) && (
                    <button
                      type="button"
                      onClick={() => setDeletePhotoTarget(lightboxPhoto)}
                      className="h-9 px-3 rounded-xl bg-rose-500/16 text-rose-100 border border-rose-400/30 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Verwijderen</span>
                    </button>
                  )}
                </div>
              </div>

              <CommentsSection
                entityType="photo"
                entityId={lightboxPhoto.id}
                label={lightboxIsVideo ? 'Reacties op dit filmpje' : 'Reacties op deze foto'}
                placeholder={
                  lightboxIsVideo ? 'Reageer op dit filmpje...' : 'Reageer op deze foto...'
                }
                notifyTitle={lightboxIsVideo ? 'Reactie op een filmpje' : 'Reactie op een foto'}
                notifyPage="photos"
                defaultOpen
              />
            </div>
          </div>
        </div>,
        document.body,
      )}

      <ConfirmModal
        open={Boolean(deletePhotoTarget)}
        title={deletePhotoTarget?.mediaType === 'video' ? 'Filmpje verwijderen' : 'Foto verwijderen'}
        description={
          deletePhotoTarget?.mediaType === 'video'
            ? 'Weet je zeker dat je dit filmpje uit het album wilt verwijderen?'
            : 'Weet je zeker dat je deze foto wilt verwijderen?'
        }
        onConfirm={handleDeletePhoto}
        onCancel={() => setDeletePhotoTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteAlbumTarget)}
        title="Album verwijderen"
        description={`Weet je zeker dat je album "${deleteAlbumTarget?.title}" wilt verwijderen?`}
        onConfirm={handleDeleteAlbum}
        onCancel={() => setDeleteAlbumTarget(null)}
      />
    </div>
  );
}
