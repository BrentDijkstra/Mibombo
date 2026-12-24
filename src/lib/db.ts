import {
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, makeSafeId, OperationType } from './firebase';
import {
  ALLOWED_MEMBERS,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_SITE_CONFIG,
} from './constants';
import { slugifyMemberKey } from './helpers';
import type {
  Activity,
  CommentEntityType,
  HomePhoto,
  Member,
  MemberKey,
  PageId,
  SiteConfig,
  UserPrivate,
  VideoProvider,
} from '../types';

export async function createNotification(params: {
  type: string;
  title: string;
  message: string;
  targetPage: PageId;
  targetId?: string;
  actorUid: string;
  actorName: string;
}) {
  const id = makeSafeId('notif');
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'notifications', id), {
      type: params.type,
      title: params.title.slice(0, 120),
      message: params.message.slice(0, 300),
      targetPage: params.targetPage,
      targetId: params.targetId || '',
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 60),
      readBy: { [params.actorUid]: true },
      createdAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
  }
}

export async function logAdminAction(params: {
  actorUid: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
}) {
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, 60),
      action: params.action.slice(0, 80),
      entityType: params.entityType.slice(0, 60),
      entityId: params.entityId || '',
      summary: params.summary.slice(0, 300),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function moveToTrashAndDelete(params: {
  entityType: string;
  collectionName: string;
  originalId: string;
  label: string;
  data: Record<string, unknown>;
  deletedByUid: string;
  deletedByName: string;
  isAdmin: boolean;
}) {
  const { entityType, collectionName, originalId, label, data, deletedByUid, deletedByName, isAdmin } = params;
  try {
    if (isAdmin) {
      const trashId = makeSafeId('trash');
      const batch = writeBatch(db);
      batch.set(doc(db, 'trash', trashId), {
        entityType,
        originalId,
        label: label.slice(0, 160),
        data,
        deletedByUid,
        deletedByName: deletedByName.slice(0, 60),
        deletedAt: new Date().toISOString(),
      });
      batch.delete(doc(db, collectionName, originalId));
      await batch.commit();
      await logAdminAction({
        actorUid: deletedByUid,
        actorName: deletedByName,
        action: 'verwijderd_naar_prullenbak',
        entityType,
        entityId: originalId,
        summary: `Verwijderd: ${label}`,
      });
    } else {
      await deleteDoc(doc(db, collectionName, originalId));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${collectionName}/${originalId}`);
  }
}

export async function bootstrapBrentAccount(uid: string, email: string, displayName?: string | null) {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'admins', uid),
      {
        uid,
        memberKey: 'brent',
        email,
        grantedAt: now,
      },
      { merge: true },
    );

    const brentRef = doc(db, 'members', 'brent');
    const brentSnap = await getDoc(brentRef);
    if (!brentSnap.exists()) {
      for (const m of ALLOWED_MEMBERS) {
        batch.set(doc(db, 'members', m.memberKey), {
          memberKey: m.memberKey,
          name: m.name,
          displayName: m.memberKey === 'brent' ? displayName || m.name : m.name,
          role: m.role,
          isAdmin: m.isAdmin,
          claimed: m.memberKey === 'brent',
          claimedUid: m.memberKey === 'brent' ? uid : '',
          onboardingCompleted: m.memberKey === 'brent',
          bio: '',
          birthdayDay: null,
          birthdayMonth: null,
          recurringAvailability: {},
          updatedAt: now,
        });
      }
    } else if (!brentSnap.data()?.claimedUid) {
      batch.update(brentRef, {
        claimed: true,
        claimedUid: uid,
        updatedAt: now,
      });
    }

    batch.set(
      doc(db, 'userPrivate', uid),
      {
        uid,
        email,
        memberKey: 'brent',
        role: 'admin',
        notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
        updatedAt: now,
      },
      { merge: true },
    );

    const cfgSnap = await getDoc(doc(db, 'siteConfig', 'main'));
    if (!cfgSnap.exists()) {
      batch.set(doc(db, 'siteConfig', 'main'), {
        ...DEFAULT_SITE_CONFIG,
        updatedAt: now,
        updatedBy: 'Brent',
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'bootstrap_brent');
  }
}

export async function claimInviteToken(params: {
  token: string;
  uid: string;
  email: string;
  displayName?: string | null;
}): Promise<{ ok: boolean; error?: string; memberKey?: MemberKey }> {
  const { token, uid, email, displayName } = params;
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { ok: false, error: 'Vul een geldige uitnodigingscode in.' };
  }
  try {
    const inviteRef = doc(db, 'invites', cleanToken);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) {
      return { ok: false, error: 'Deze uitnodigingslink bestaat niet of is ingetrokken.' };
    }
    const invite = inviteSnap.data();
    if (invite.status !== 'open') {
      return { ok: false, error: 'Deze uitnodiging is al gebruikt of ingetrokken.' };
    }

    const memberKey = invite.memberKey as MemberKey;
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    batch.update(inviteRef, {
      status: 'used',
      usedByUid: uid,
      usedAt: now,
    });

    batch.update(doc(db, 'members', memberKey), {
      claimed: true,
      claimedUid: uid,
      displayName: (displayName || invite.memberName || memberKey).slice(0, 60),
      onboardingCompleted: false,
      updatedAt: now,
    });

    batch.set(doc(db, 'userPrivate', uid), {
      uid,
      email,
      memberKey,
      role: 'member',
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      updatedAt: now,
    });

    await batch.commit();
    return { ok: true, memberKey };
  } catch (err) {
    console.error('Invite claim error:', err);
    return {
      ok: false,
      error:
        'Kon de uitnodiging niet activeren. Controleer of je met een geverifieerd e-mailadres bent ingelogd en of dit account nog niet is gekoppeld.',
    };
  }
}

export async function approveActivityWithLinks(params: {
  activity: Activity;
  finalDate: string;
  createPotRequest: boolean;
  potParticipants: Member[];
  actorUid: string;
  actorName: string;
  defaultAlbumCover: string;
}) {
  const {
    activity,
    finalDate,
    createPotRequest,
    potParticipants,
    actorUid,
    actorName,
    defaultAlbumCover,
  } = params;
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  const albumId = activity.albumId || makeSafeId('album');
  if (!activity.albumId) {
    batch.set(doc(db, 'albums', albumId), {
      title: activity.title.slice(0, 120),
      description: `Automatisch aangemaakt album voor activiteit: ${activity.title}`.slice(0, 400),
      coverUrl: defaultAlbumCover,
      activityId: activity.id,
      photoCount: 0,
      createdByUid: actorUid,
      createdByName: actorName.slice(0, 60),
      createdAt: now,
      updatedAt: now,
    });
  }

  let potRequestId = activity.potRequestId || '';
  if (createPotRequest && !potRequestId && (activity.estimatedCost || 0) > 0 && potParticipants.length > 0) {
    potRequestId = makeSafeId('pot');
    const perPerson = Math.round(((activity.estimatedCost || 0) / potParticipants.length) * 100) / 100;
    const shares: Record<string, { name: string; uid?: string; amount: number; status: 'open'; updatedAt: string }> = {};
    potParticipants.forEach((m) => {
      shares[m.memberKey] = {
        name: m.displayName || m.name,
        uid: m.claimedUid || '',
        amount: perPerson,
        status: 'open',
        updatedAt: now,
      };
    });
    batch.set(doc(db, 'potRequests', potRequestId), {
      title: activity.title.slice(0, 120),
      description: `Gekoppeld kostenverzoek voor ${activity.title}.`.slice(0, 400),
      totalAmount: Number(activity.estimatedCost || 0),
      dueDate: finalDate.slice(0, 10),
      paymentLink: '',
      activityId: activity.id,
      shares,
      creatorUid: actorUid,
      creatorName: actorName.slice(0, 60),
      createdAt: now,
      updatedAt: now,
    });
  }

  batch.update(doc(db, 'activities', activity.id), {
    status: 'approved',
    finalDate,
    albumId,
    potRequestId,
    updatedAt: now,
  });

  try {
    await batch.commit();
    await createNotification({
      type: 'activity_approved',
      title: 'Activiteit vastgesteld',
      message: `${activity.title} is goedgekeurd${finalDate ? ` en gepland op ${finalDate.slice(0, 10)}` : ''}. Er is automatisch een Fotoboek-album aangemaakt.`,
      targetPage: 'activities',
      targetId: activity.id,
      actorUid,
      actorName,
    });
    await logAdminAction({
      actorUid,
      actorName,
      action: 'activiteit_vastgesteld',
      entityType: 'activities',
      entityId: activity.id,
      summary: `${activity.title} vastgesteld (album ${albumId}${potRequestId ? `, pot ${potRequestId}` : ''})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `activities/${activity.id}`);
  }
}

export async function addPhotoToAlbum(params: {
  albumId: string;
  imageUrl: string;
  caption: string;
  uploadedByUid: string;
  uploadedByName: string;
  isDataUrl?: boolean;
}) {
  const { albumId, imageUrl, caption, uploadedByUid, uploadedByName } = params;
  const id = makeSafeId('photo');
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'photos', id), {
      albumId,
      caption: caption.slice(0, 240),
      imageUrl,
      uploadedByUid,
      uploadedByName: uploadedByName.slice(0, 60),
      createdAt: now,
    });
    const albumUpdate: Record<string, unknown> = {
      photoCount: increment(1),
      updatedAt: now,
    };
    if (imageUrl.length < 340_000) {
      albumUpdate.coverUrl = imageUrl;
    }
    batch.update(doc(db, 'albums', albumId), albumUpdate);
    await batch.commit();
    await createNotification({
      type: 'photo',
      title: 'Nieuwe foto toegevoegd',
      message: `${uploadedByName} voegde een foto toe aan het Fotoboek.`,
      targetPage: 'photos',
      targetId: albumId,
      actorUid: uploadedByUid,
      actorName: uploadedByName,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `photos/${id}`);
  }
}

export async function addVideoToAlbum(params: {
  albumId: string;
  videoUrl: string;
  videoProvider: VideoProvider;
  thumbnailUrl?: string;
  caption: string;
  durationLabel?: string;
  uploadedByUid: string;
  uploadedByName: string;
}) {
  const {
    albumId,
    videoUrl,
    videoProvider,
    thumbnailUrl = '',
    caption,
    durationLabel = '',
    uploadedByUid,
    uploadedByName,
  } = params;
  const id = makeSafeId('video');
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'photos', id), {
      albumId,
      caption: caption.slice(0, 240),
      imageUrl: thumbnailUrl,
      mediaType: 'video',
      videoUrl: videoUrl.slice(0, 1000),
      videoProvider,
      durationLabel: durationLabel.trim().slice(0, 20),
      uploadedByUid,
      uploadedByName: uploadedByName.slice(0, 60),
      createdAt: now,
    });
    const albumUpdate: Record<string, unknown> = {
      photoCount: increment(1),
      updatedAt: now,
    };
    // Only replace album cover if the video provides an actual image thumbnail (e.g. YouTube)
    if (thumbnailUrl && thumbnailUrl.length < 340_000) {
      albumUpdate.coverUrl = thumbnailUrl;
    }
    batch.update(doc(db, 'albums', albumId), albumUpdate);
    await batch.commit();
    await createNotification({
      type: 'photo',
      title: 'Nieuw filmpje toegevoegd',
      message: `${uploadedByName} voegde een filmpje toe aan het Fotoboek.`,
      targetPage: 'photos',
      targetId: albumId,
      actorUid: uploadedByUid,
      actorName: uploadedByName,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `photos/${id}`);
    throw err;
  }
}

export async function saveSiteConfig(config: SiteConfig, actorUid: string, actorName: string) {
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'siteConfig', 'main'), {
      ...config,
      updatedAt: now,
      updatedBy: actorName.slice(0, 60),
    });
    await logAdminAction({
      actorUid,
      actorName,
      action: 'site_config_gewijzigd',
      entityType: 'siteConfig',
      entityId: 'main',
      summary: 'Website-instellingen, teksten of navigatie bijgewerkt.',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'siteConfig/main');
  }
}

export async function grantOrRevokeLucAdmin(params: {
  lucUid: string;
  lucEmail?: string;
  makeAdmin: boolean;
  actorUid: string;
  actorName: string;
}) {
  const { lucUid, lucEmail, makeAdmin, actorUid, actorName } = params;
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    if (makeAdmin) {
      const emailToUse = lucEmail || 'luc@mibombo.local';
      batch.set(doc(db, 'admins', lucUid), {
        uid: lucUid,
        memberKey: 'luc',
        email: emailToUse,
        grantedAt: now,
      });
      batch.update(doc(db, 'members', 'luc'), {
        role: 'admin',
        isAdmin: true,
        updatedAt: now,
      });
      batch.update(doc(db, 'userPrivate', lucUid), {
        role: 'admin',
        updatedAt: now,
      });
    } else {
      batch.delete(doc(db, 'admins', lucUid));
      batch.update(doc(db, 'members', 'luc'), {
        role: 'member',
        isAdmin: false,
        updatedAt: now,
      });
      batch.update(doc(db, 'userPrivate', lucUid), {
        role: 'member',
        updatedAt: now,
      });
    }
    await batch.commit();
    await logAdminAction({
      actorUid,
      actorName,
      action: makeAdmin ? 'luc_admin_toegekend' : 'luc_admin_ingetrokken',
      entityType: 'admins',
      entityId: lucUid,
      summary: makeAdmin
        ? 'Luc is geautoriseerd als Hoofdbeheerder.'
        : 'Hoofdbeheerdersrechten van Luc ingetrokken.',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${lucUid}`);
  }
}

export async function updateOwnNotificationPrefs(
  uid: string,
  prefs: UserPrivate['notificationPrefs'],
) {
  try {
    await updateDoc(doc(db, 'userPrivate', uid), {
      notificationPrefs: prefs,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userPrivate/${uid}`);
  }
}

export async function markNotificationRead(notifId: string, uid: string, currentReadBy: Record<string, boolean>) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      readBy: { ...currentReadBy, [uid]: true },
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function unlinkMemberAccount(params: {
  member: Member;
  resetProfile: boolean;
  oldInviteIds: string[];
  actorUid: string;
  actorName: string;
}) {
  const { member, resetProfile, oldInviteIds, actorUid, actorName } = params;
  if (member.claimedUid && member.claimedUid === actorUid) {
    throw new Error('Je kunt je eigen beheerdersaccount niet loskoppelen.');
  }
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  const memberReset: Record<string, unknown> = {
    claimed: false,
    claimedUid: '',
    onboardingCompleted: false,
    updatedAt: now,
  };
  if (member.memberKey === 'luc') {
    memberReset.role = 'admin';
    memberReset.isAdmin = true;
  }
  if (resetProfile) {
    memberReset.displayName = member.name;
    memberReset.photoUrl = '';
    memberReset.bio = '';
    memberReset.birthdayDay = null;
    memberReset.birthdayMonth = null;
    memberReset.recurringAvailability = {};
  }

  batch.update(doc(db, 'members', member.memberKey), memberReset);

  if (member.claimedUid) {
    batch.delete(doc(db, 'userPrivate', member.claimedUid));
    if (member.memberKey === 'luc') {
      batch.delete(doc(db, 'admins', member.claimedUid));
    }
  }

  oldInviteIds.forEach((invId) => {
    batch.update(doc(db, 'invites', invId), { status: 'revoked' });
  });

  try {
    await batch.commit();
    await logAdminAction({
      actorUid,
      actorName,
      action: 'lid_losgekoppeld_reset',
      entityType: 'members',
      entityId: member.memberKey,
      summary: `${member.name} is losgekoppeld van het account${resetProfile ? ' (inclusief profielreset)' : ''}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `members/${member.memberKey}`);
  }
}

export async function addGroupMemberWithInvite(params: {
  name: string;
  birthdayDay?: number | null;
  birthdayMonth?: number | null;
  actorUid: string;
  actorName: string;
  existingKeys: string[];
}): Promise<{ memberKey: string; token: string; inviteUrl: string }> {
  const cleanName = params.name.trim().slice(0, 40);
  if (!cleanName) {
    throw new Error('Vul een naam in voor het nieuwe groepslid.');
  }
  const baseKey = slugifyMemberKey(cleanName) || 'lid';
  let memberKey = baseKey;
  let counter = 2;
  while (params.existingKeys.includes(memberKey)) {
    memberKey = `${baseKey}_${counter}`.slice(0, 38);
    counter += 1;
  }

  const token = `${memberKey}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, 'members', memberKey), {
    memberKey,
    name: cleanName,
    displayName: cleanName,
    role: 'member',
    isAdmin: false,
    claimed: false,
    claimedUid: '',
    onboardingCompleted: false,
    bio: '',
    birthdayDay: params.birthdayDay ?? null,
    birthdayMonth: params.birthdayMonth ?? null,
    recurringAvailability: {},
    updatedAt: now,
  });

  batch.set(doc(db, 'invites', token), {
    token,
    memberKey,
    memberName: cleanName,
    role: 'member',
    status: 'open',
    createdByUid: params.actorUid,
    createdAt: now,
  });

  try {
    await batch.commit();
    await logAdminAction({
      actorUid: params.actorUid,
      actorName: params.actorName,
      action: 'lid_toegevoegd_met_uitnodiging',
      entityType: 'members',
      entityId: memberKey,
      summary: `Nieuw groepslid ${cleanName} toegevoegd met persoonlijke uitnodigingslink.`,
    });
    const inviteUrl = `${window.location.origin}/?invite=${encodeURIComponent(token)}`;
    return { memberKey, token, inviteUrl };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `members/${memberKey}`);
    throw err;
  }
}

export async function sendChatMessage(params: {
  text: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
}) {
  const cleanText = params.text.trim().slice(0, 1000);
  if (!cleanText) return;
  const id = makeSafeId('chat');
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'chatMessages', id), {
      text: cleanText,
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 60),
      authorPhotoUrl: (params.authorPhotoUrl || '').slice(0, 340000),
      createdAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `chatMessages/${id}`);
  }
}

export async function deleteChatMessage(messageId: string) {
  try {
    await deleteDoc(doc(db, 'chatMessages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `chatMessages/${messageId}`);
  }
}

export async function addItemComment(params: {
  entityType: CommentEntityType;
  entityId: string;
  text: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  notifyTitle?: string;
  notifyPage?: PageId;
}) {
  const cleanText = params.text.trim().slice(0, 600);
  if (!cleanText) return;
  const id = makeSafeId('cmt');
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'comments', id), {
      entityType: params.entityType,
      entityId: params.entityId,
      text: cleanText,
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 60),
      authorPhotoUrl: (params.authorPhotoUrl || '').slice(0, 340000),
      createdAt: now,
    });
    if (params.notifyTitle && params.notifyPage) {
      await createNotification({
        type: 'comment',
        title: params.notifyTitle,
        message: `${params.authorName}: ${cleanText.slice(0, 120)}`,
        targetPage: params.notifyPage,
        targetId: params.entityId,
        actorUid: params.authorUid,
        actorName: params.authorName,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `comments/${id}`);
  }
}

export async function deleteItemComment(commentId: string) {
  try {
    await deleteDoc(doc(db, 'comments', commentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `comments/${commentId}`);
  }
}

export async function addBirthdayMessage(params: {
  targetMemberKey: string;
  targetName: string;
  text: string;
  visibleToBirthdayPerson: boolean;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
}) {
  const cleanText = params.text.trim().slice(0, 600);
  if (!cleanText) return;
  const id = makeSafeId('bday');
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'birthdayMessages', id), {
      targetMemberKey: params.targetMemberKey,
      text: cleanText,
      visibleToBirthdayPerson: params.visibleToBirthdayPerson,
      authorUid: params.authorUid,
      authorName: params.authorName.slice(0, 60),
      authorPhotoUrl: (params.authorPhotoUrl || '').slice(0, 340000),
      createdAt: now,
    });
    // Only send group notification if visible to everyone (so we never leak hidden messages!)
    if (params.visibleToBirthdayPerson) {
      await createNotification({
        type: 'birthday',
        title: `Bericht voor ${params.targetName}`,
        message: `${params.authorName} plaatste een verjaardagsbericht voor ${params.targetName}.`,
        targetPage: 'birthdays',
        targetId: params.targetMemberKey,
        actorUid: params.authorUid,
        actorName: params.authorName,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `birthdayMessages/${id}`);
  }
}

export async function deleteBirthdayMessage(messageId: string) {
  try {
    await deleteDoc(doc(db, 'birthdayMessages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `birthdayMessages/${messageId}`);
  }
}

export async function saveHomePhoto(params: {
  memberKey: MemberKey;
  memberName: string;
  imageUrl: string;
  actorUid: string;
  actorName: string;
  isReplace?: boolean;
}) {
  const { memberKey, memberName, imageUrl, actorUid, actorName, isReplace } = params;
  const now = new Date().toISOString();
  try {
    await setDoc(doc(db, 'homePhotos', memberKey), {
      memberKey,
      memberName: memberName.slice(0, 60),
      imageUrl,
      updatedByUid: actorUid,
      updatedByName: actorName.slice(0, 60),
      updatedAt: now,
    });
    await logAdminAction({
      actorUid,
      actorName,
      action: isReplace ? 'homefoto_vervangen' : 'homefoto_toegevoegd',
      entityType: 'homePhotos',
      entityId: memberKey,
      summary: `Homefoto ${isReplace ? 'vervangen' : 'gekoppeld'} voor ${memberName}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `homePhotos/${memberKey}`);
    throw err;
  }
}

export async function reassignHomePhoto(params: {
  fromMemberKey: MemberKey;
  fromMemberName: string;
  toMemberKey: MemberKey;
  toMemberName: string;
  existingPhotos: HomePhoto[];
  actorUid: string;
  actorName: string;
}) {
  const {
    fromMemberKey,
    fromMemberName,
    toMemberKey,
    toMemberName,
    existingPhotos,
    actorUid,
    actorName,
  } = params;
  if (fromMemberKey === toMemberKey) return;

  const source = existingPhotos.find((h) => h.memberKey === fromMemberKey);
  if (!source) return;
  const target = existingPhotos.find((h) => h.memberKey === toMemberKey);
  const now = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, 'homePhotos', toMemberKey), {
    memberKey: toMemberKey,
    memberName: toMemberName.slice(0, 60),
    imageUrl: source.imageUrl,
    updatedByUid: actorUid,
    updatedByName: actorName.slice(0, 60),
    updatedAt: now,
  });

  if (target) {
    // Swap photos cleanly so neither image is lost
    batch.set(doc(db, 'homePhotos', fromMemberKey), {
      memberKey: fromMemberKey,
      memberName: fromMemberName.slice(0, 60),
      imageUrl: target.imageUrl,
      updatedByUid: actorUid,
      updatedByName: actorName.slice(0, 60),
      updatedAt: now,
    });
  } else {
    batch.delete(doc(db, 'homePhotos', fromMemberKey));
  }

  try {
    await batch.commit();
    await logAdminAction({
      actorUid,
      actorName,
      action: target ? 'homefotos_gewisseld' : 'homefoto_verplaatst',
      entityType: 'homePhotos',
      entityId: toMemberKey,
      summary: target
        ? `Homefoto’s gewisseld tussen ${fromMemberName} en ${toMemberName}.`
        : `Homefoto verplaatst van ${fromMemberName} naar ${toMemberName}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `homePhotos/${toMemberKey}`);
    throw err;
  }
}

export async function deleteHomePhoto(params: {
  memberKey: MemberKey;
  memberName: string;
  actorUid: string;
  actorName: string;
}) {
  const { memberKey, memberName, actorUid, actorName } = params;
  try {
    await deleteDoc(doc(db, 'homePhotos', memberKey));
    await logAdminAction({
      actorUid,
      actorName,
      action: 'homefoto_verwijderd',
      entityType: 'homePhotos',
      entityId: memberKey,
      summary: `Homefoto verwijderd voor ${memberName}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `homePhotos/${memberKey}`);
    throw err;
  }
}

