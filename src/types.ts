export type MemberKey = string;

export type MemberRole = 'admin' | 'member';

export type PageId =
  | 'hub'
  | 'meetups'
  | 'chat'
  | 'activities'
  | 'photos'
  | 'birthdays'
  | 'calendar'
  | 'pot'
  | 'mybombo'
  | 'admin';

export type AvailabilityStatus = 'available' | 'unavailable' | 'unset';

export interface NotificationPrefs {
  meetups: boolean;
  activities: boolean;
  chat: boolean;
  photos: boolean;
  pot: boolean;
  announcements: boolean;
}

export interface Member {
  memberKey: MemberKey;
  name: string;
  displayName: string;
  role: MemberRole;
  isAdmin: boolean;
  photoUrl?: string;
  bio?: string;
  birthdayDay?: number | null;
  birthdayMonth?: number | null;
  claimed: boolean;
  claimedUid?: string;
  onboardingCompleted?: boolean;
  recurringAvailability?: Record<string, AvailabilityStatus>; // '0'..'6' (Sun..Sat)
  updatedAt?: string;
}

export interface UserPrivate {
  uid: string;
  email: string;
  memberKey: MemberKey;
  role: MemberRole;
  notificationPrefs?: NotificationPrefs;
  updatedAt?: string;
}

export interface Invite {
  id: string;
  token: string;
  memberKey: MemberKey;
  memberName: string;
  role: MemberRole;
  status: 'open' | 'used' | 'revoked';
  createdByUid: string;
  createdAt?: string;
  usedByUid?: string;
  usedAt?: string;
}

export interface SiteConfig {
  appName: string;
  slogan: string;
  tagline?: string;
  logoUrl?: string;
  announcement?: string;
  navLabels?: Record<string, string>;
  navOrder?: string[];
  pageTitles?: Record<string, string>;
  pageDescriptions?: Record<string, string>;
  updatedAt?: string;
  updatedBy?: string;
}

export type ResponseChoice = 'going' | 'maybe' | 'no';

export interface MeetupResponse {
  name: string;
  status: ResponseChoice;
  updatedAt: string;
}

export type RecurrenceRule = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface Meetup {
  id: string;
  title: string;
  description?: string;
  scheduledAt: string;
  organizerAttending: boolean;
  creatorUid: string;
  creatorName: string;
  responses: Record<string, MeetupResponse>;
  status: 'active' | 'confirmed' | 'cancelled';
  actualAttendees?: string[];
  pollId?: string;
  locationName?: string;
  locationAddress?: string;
  locationLat?: number | null;
  locationLng?: number | null;
  locationPlaceId?: string;
  recurrenceSeriesId?: string;
  recurrenceRule?: RecurrenceRule;
  recurrenceCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ActivityVote {
  name: string;
  vote: 'yes' | 'no';
  updatedAt: string;
}

export interface Activity {
  id: string;
  title: string;
  description?: string;
  proposedDate?: string;
  finalDate?: string;
  estimatedCost?: number;
  locationName?: string;
  locationAddress?: string;
  extraInfo?: string;
  decisionMode: 'majority' | 'admin';
  votingEndsAt: string;
  status: 'voting' | 'approved' | 'rejected' | 'extended';
  votes: Record<string, ActivityVote>;
  participation: Record<string, MeetupResponse>;
  albumId?: string;
  potRequestId?: string;
  creatorUid: string;
  creatorName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Album {
  id: string;
  title: string;
  description?: string;
  coverUrl?: string;
  activityId?: string;
  photoCount: number;
  createdByUid: string;
  createdByName: string;
  createdAt?: string;
  updatedAt?: string;
}

export type VideoProvider = 'youtube' | 'drive' | 'vimeo' | 'direct';

export interface Photo {
  id: string;
  albumId: string;
  caption?: string;
  imageUrl: string;
  mediaType?: 'photo' | 'video';
  videoUrl?: string;
  videoProvider?: VideoProvider;
  durationLabel?: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: string;
}

export interface HomePhoto {
  id: string;
  memberKey: MemberKey;
  memberName: string;
  imageUrl: string;
  updatedByUid: string;
  updatedByName: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  createdAt: string;
}

export type CommentEntityType = 'meetup' | 'activity' | 'calendar' | 'pot' | 'photo' | 'album';

export interface ItemComment {
  id: string;
  entityType: CommentEntityType;
  entityId: string;
  text: string;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  createdAt: string;
}

export interface BirthdayMessage {
  id: string;
  targetMemberKey: MemberKey;
  text: string;
  visibleToBirthdayPerson: boolean;
  authorUid: string;
  authorName: string;
  authorPhotoUrl?: string;
  createdAt: string;
}

export interface AvailabilityOverride {
  id: string;
  uid: string;
  memberKey: MemberKey;
  memberName: string;
  dateKey: string;
  status: AvailabilityStatus;
  note?: string;
  updatedAt?: string;
}

export type PaymentStatus = 'open' | 'reported' | 'paid';

export interface PotShare {
  name: string;
  uid?: string;
  amount: number;
  status: PaymentStatus;
  updatedAt: string;
}

export interface PotRequest {
  id: string;
  title: string;
  description?: string;
  totalAmount: number;
  dueDate?: string;
  paymentLink?: string;
  activityId?: string;
  shares: Record<string, PotShare>;
  creatorUid: string;
  creatorName: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  targetPage: PageId;
  targetId?: string;
  actorUid: string;
  actorName: string;
  readBy: Record<string, boolean>;
  createdAt?: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt?: string;
}

export interface TrashItem {
  id: string;
  entityType: string;
  originalId: string;
  label: string;
  data: Record<string, unknown>;
  deletedByUid: string;
  deletedByName: string;
  deletedAt?: string;
}

export interface IntegrationStatus {
  geminiConfigured: boolean;
  googleMapsConfigured: boolean;
  whatsappConfigured: boolean;
  paymentsConfigured: boolean;
}
