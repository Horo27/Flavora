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

export interface ApiErrorBody {
  error: { code: string; message: string; details?: Record<string, string[]> | unknown };
}
