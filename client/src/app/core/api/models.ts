// Tipurile răspunsurilor API (oglindesc serializatorii din server/src/modules/*/serializers.ts).

export type Role = 'USER' | 'INFLUENCER' | 'ADMIN';
export type Rank = 'INCEPATOR' | 'AJUTOR_DE_BUCATAR' | 'BUCATAR' | 'SOUS_CHEF' | 'BUCATAR_SEF';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type Visibility = 'PUBLIC' | 'PRIVATE' | 'UNLISTED';
export type Unit = 'G' | 'KG' | 'ML' | 'L' | 'CUP' | 'TBSP' | 'TSP' | 'GLASS' | 'PIECE' | 'PINCH' | 'TO_TASTE';
export type RecipeSort = 'new' | 'popular' | 'cooked';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  rank: Rank;
  rankLabel: string;
  bio: string | null;
}

export interface CurrentUser extends PublicUser {
  email: string;
  role: Role;
  points: number;
  birthDate: string;
  suspendedUntil: string | null;
  createdAt: string;
}

export interface Badge {
  id: number;
  name: string;
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | null;
  awardedAt: string;
}

export interface UserProfile extends PublicUser {
  points: number;
  createdAt: string;
  recipesCount: number;
  followersCount: number;
  followingCount: number;
  /** false pentru vizitatori și pe profilul propriu (U8) */
  followedByMe: boolean;
  badges: Badge[];
}

export interface Category {
  id: number;
  name: string;
  slug: string;
}

export interface Technique {
  id: number;
  name: string;
  slug: string;
  description: string | null;
}

export interface Ingredient {
  id: number;
  name: string;
  slug: string;
  isStaple: boolean;
}

export interface RecipeSummary {
  id: string;
  title: string;
  coverUrl: string | null;
  difficulty: Difficulty;
  prepMinutes: number;
  servings: number;
  visibility: Visibility;
  status: 'VISIBLE' | 'HIDDEN' | 'DELETED';
  likesCount: number;
  cookedCount: number;
  category: Pick<Category, 'id' | 'name' | 'slug'>;
  author: PublicUser;
  createdAt: string;
}

/** Rezultat „Ce am în frigider” (U3); `missing` nu conține ingredientele de bază (`isStaple`). */
export interface FridgeRecipe extends RecipeSummary {
  missingCount: number;
  missing: { id: number; name: string }[];
}

export interface RecipeIngredient {
  ingredientId: number;
  name: string;
  isStaple: boolean;
  gramsPerMl: number | null;
  gramsPerPiece: number | null;
  quantity: number | null;
  unit: Unit;
  note: string | null;
}

export interface RecipeDetail extends Omit<RecipeSummary, 'coverUrl'> {
  description: string | null;
  shareToken?: string | null;
  images: { id: string; url: string; position: number }[];
  steps: { position: number; text: string }[];
  ingredients: RecipeIngredient[];
  techniques: Pick<Technique, 'id' | 'name' | 'slug'>[];
  /** sfaturile utile fixate sus pe rețetă (U11), cele mai recent marcate, cel mult 3 */
  usefulTips: UsefulTip[];
  /** cererile de ajutor vizibile, pentru eticheta tabului „Ajutor (N)” */
  helpRequestsCount: number;
  /** false pentru vizitatorii neautentificați (U6) */
  likedByMe: boolean;
  /** comentariile vizibile, pentru eticheta tabului „Comentarii (N)” */
  commentsCount: number;
  isAuthor: boolean;
  updatedAt: string;
}

export interface UsefulTip {
  id: string;
  text: string;
  author: PublicUser;
  markedUsefulAt: string;
}

export interface RecipeInput {
  title: string;
  description: string | null;
  categoryId: number;
  servings: number;
  prepMinutes: number;
  difficulty: Difficulty;
  visibility: Visibility;
  techniqueIds: number[];
  ingredients: { ingredientId: number; quantity: number | null; unit: Unit; note?: string }[];
  steps: string[];
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

// ───────────── Gamification (U9–U12): cooking/, help/, gamification/ în server ─────────────

export type CookOutcome = 'SUCCESS' | 'FAILED';
export type BadgeTier = 'BRONZE' | 'SILVER' | 'GOLD';
export type PointReason =
  | 'COOKED_RECIPE'
  | 'RECIPE_COOKED_BY_OTHER'
  | 'USEFUL_TIP'
  | 'LIKE_RECEIVED'
  | 'CHALLENGE_PARTICIPATION'
  | 'CHALLENGE_WIN'
  | 'ADMIN_ADJUSTMENT';
/** de ce un „Am gătit-o” reușit nu a adus puncte */
export type NoPointsReason = 'OWN_RECIPE' | 'ALREADY_REWARDED' | 'DAILY_LIMIT';

export interface CookLog {
  id: string;
  recipeId: string;
  outcome: CookOutcome;
  note: string | null;
  photoUrl: string | null;
  author: PublicUser;
  createdAt: string;
}

export interface CookReward {
  points: number;
  noPointsReason?: NoPointsReason;
  badges: { id: number; name: string }[];
  rankUp?: { rank: Rank; label: string };
}

/** Răspunsul la POST /recipes/:id/cooked: `reward` doar la succes, `helpRequestId` doar la eșec. */
export interface CookResult {
  cookLog: CookLog;
  reward?: CookReward;
  helpRequestId?: string;
}

export interface HelpAnswer {
  id: string;
  helpRequestId: string;
  text: string;
  isUsefulTip: boolean;
  markedUsefulAt: string | null;
  author: PublicUser;
  createdAt: string;
}

export interface HelpRequest {
  id: string;
  recipeId: string;
  description: string;
  photoUrl: string | null;
  /** creată automat dintr-un „Nu a ieșit” */
  fromFailedCook: boolean;
  author: PublicUser;
  createdAt: string;
  /** întâi sfaturile utile, apoi celelalte, de la cel mai vechi la cel mai nou */
  answers: HelpAnswer[];
}

export interface MarkUsefulResult {
  answer: HelpAnswer;
  pointsAwarded: number;
  /** sfatul a fost fixat, dar perechea autor → utilizator a atins limita lunară */
  limitReached: boolean;
  alreadyMarked: boolean;
}

export interface RankRule {
  rank: Rank;
  label: string;
  minPoints: number;
  unlocks: string;
}

export interface GamificationRules {
  points: {
    cookedRecipe: Record<Difficulty, number>;
    recipeCookedByOther: number;
    usefulTip: number;
    challengeParticipation: number;
    challengeWin: number;
    likeReceived: number;
  };
  limits: { usefulTipsSamePairPerMonth: number; likePointsPerDay: number; cookedRecipesPerDay: number };
  ranks: RankRule[];
  techniqueBadgeThresholds: Record<BadgeTier, number>;
}

export interface TechniqueProgress {
  id: number;
  name: string;
  /** rețete distincte ale altora, gătite cu succes cu tehnica asta */
  recipesCooked: number;
  tiers: { badgeId: number; name: string; tier: BadgeTier; threshold: number; awardedAt: string | null }[];
}

export interface PointHistoryItem {
  id: string;
  amount: number;
  reason: PointReason;
  createdAt: string;
  revoked: boolean;
  recipe: { id: string; title: string } | null;
}

export interface Progress {
  points: number;
  rank: Rank;
  rankLabel: string;
  nextRank: (RankRule & { pointsToGo: number }) | null;
  techniques: TechniqueProgress[];
  /** ultimele 20 de tranzacții, cele mai noi primele */
  transactions: PointHistoryItem[];
}

// ───────────── Social (U6): social/ în server ─────────────

/** Răspunsul la PUT și DELETE /recipes/:id/like. */
export interface LikeResult {
  liked: boolean;
  likesCount: number;
}

export interface RecipeComment {
  id: string;
  recipeId: string;
  text: string;
  author: PublicUser;
  createdAt: string;
}

// ───────────── Colecții (U7): collections/ în server ─────────────

export interface CollectionSummary {
  id: string;
  name: string;
  /** doar rețetele pe care proprietarul le mai poate vedea (vizibile, publice sau ale lui) */
  recipesCount: number;
  /** poza rețetei salvate cel mai recent */
  coverUrl: string | null;
  createdAt: string;
  /** doar când lista e cerută cu ?recipeId= */
  containsRecipe?: boolean;
}

export interface CollectionDetail {
  collection: CollectionSummary;
  /** cele salvate cel mai recent primele */
  recipes: Paginated<RecipeSummary>;
}

// ───────────── Raportări (U16, M1): reports/ în server ─────────────

export type ReportTarget = 'RECIPE' | 'COOK_LOG' | 'COMMENT' | 'HELP_REQUEST' | 'HELP_ANSWER' | 'USER';
export type ReportReason = 'FOOD_SAFETY' | 'COPYRIGHT' | 'ABUSE' | 'SPAM' | 'OTHER';
export type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';

export interface ReportInput {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  /** obligatoriu la OTHER, cel mult 1000 de caractere */
  details?: string;
  /** token-ul rețetelor „doar cu link” */
  share?: string;
}

export interface Report {
  id: string;
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
}

// ───────────── Moderare (M1, M2, M4): moderation/ în server ─────────────

export type ModerationAction = 'KEEP' | 'HIDE' | 'DELETE' | 'WARN_AUTHOR' | 'SUSPEND_USER';
export type ContentStatus = 'VISIBLE' | 'HIDDEN' | 'DELETED';

/** Previzualizarea țintei unei raportări (reports/targets.ts). */
export interface TargetPreview {
  /** titlul rețetei sau numele utilizatorului */
  title: string;
  text: string | null;
  photoUrl: string | null;
  author: PublicUser;
  /** calea din aplicație, cu ?tab= și ?share= unde e cazul */
  link: string;
}

export interface QueueReport {
  id: string;
  reason: ReportReason;
  details: string | null;
  priority: number;
  createdAt: string;
}

/** Raportările deschise pe aceeași țintă. */
export interface QueueGroup {
  targetType: ReportTarget;
  targetId: string;
  priority: number;
  reportsCount: number;
  /** motivele distincte, de la cel mai grav */
  reasons: ReportReason[];
  oldestAt: string;
  /** raportarea pe care se ia decizia; decizia le închide pe toate din grup */
  reportId: string;
  reports: QueueReport[];
  /** null dacă ținta nu mai există */
  target: { status: ContentStatus | null; preview: TargetPreview } | null;
}

export interface DecisionInput {
  action: ModerationAction;
  /** cel puțin 10 caractere */
  justification: string;
  /** 1–30, doar la SUSPEND_USER */
  suspendDays?: number;
}

export interface DecisionResult {
  decision: {
    id: string;
    reportId: string;
    action: ModerationAction;
    justification: string;
    suspendDays: number | null;
    createdAt: string;
  };
  closedReports: number;
}

// ───────────── Panoul administratorului (A1, A2, Q8): admin/ în server ─────────────

/** Un cont, cum îl vede administratorul. E-mailul apare doar aici. */
export interface AdminUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  email: string;
  role: Role;
  rank: Rank;
  rankLabel: string;
  points: number;
  /** null dacă nu e suspendat (sau dacă suspendarea a expirat) */
  suspendedUntil: string | null;
  createdAt: string;
}

export type CatalogKind = 'categories' | 'techniques' | 'ingredients';

/** Un element din catalog, cu numărul de rețete care îl folosesc. */
export interface CatalogItem {
  id: number;
  name: string;
  slug: string;
  recipesCount: number;
  /** doar la tehnici */
  description?: string | null;
  /** doar la ingrediente */
  isStaple?: boolean;
  gramsPerMl?: number | null;
  gramsPerPiece?: number | null;
}

export interface CatalogInput {
  name?: string;
  description?: string | null;
  isStaple?: boolean;
  gramsPerMl?: number | null;
  gramsPerPiece?: number | null;
}

export type AuditAction =
  | 'MODERATION_DECISION'
  | 'ROLE_CHANGED'
  | 'USER_SUSPENDED'
  | 'USER_UNSUSPENDED'
  | 'CATALOG_CREATED'
  | 'CATALOG_UPDATED'
  | 'CATALOG_DELETED'
  | 'ACCOUNT_DELETED';

/** O intrare din jurnalul de audit (Q8). */
export interface AuditEntry {
  id: string;
  action: AuditAction;
  actor: { id: string; username: string; displayName: string } | null;
  /** ex. User, Category, COOK_LOG */
  targetType: string | null;
  targetId: string | null;
  /** numele de acum al țintei; null dacă nu mai există */
  target: { title: string; author: string | null; link: string | null } | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, string[]> | unknown };
}

// ───────────── Notificări (U15): notifications/ în server ─────────────

export type NotificationType =
  | 'COMMENT'
  | 'HELP_REQUEST'
  | 'HELP_ANSWER'
  | 'USEFUL_TIP'
  | 'BADGE'
  | 'RANK_UP'
  | 'REPORT_DECISION'
  | 'CHALLENGE'
  | 'FOLLOW'
  | 'NEW_RECIPE';

export interface AppNotification {
  id: string;
  type: NotificationType;
  message: string;
  /** o rută din client, ex. /recipes/<id>?tab=comentarii; null dacă ținta nu se mai poate deschide */
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsPage extends Paginated<AppNotification> {
  unreadCount: number;
}

// ───────────── Urmărire și flux (U8): follows/ în server ─────────────

export interface FollowResult {
  following: boolean;
  followersCount: number;
}

/** O rețetă publică nouă sau un „Am gătit-o” reușit, de la cineva pe care îl urmărești. */
export type FeedItem =
  | { kind: 'RECIPE'; id: string; createdAt: string; recipe: RecipeSummary }
  | { kind: 'COOKED'; id: string; createdAt: string; recipe: RecipeSummary; cookLog: CookLog };

export interface FeedPage {
  items: FeedItem[];
  /** null când nu mai sunt elemente */
  nextCursor: string | null;
  followingCount: number;
}
