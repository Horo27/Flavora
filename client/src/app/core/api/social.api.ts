import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { LikeResult, Paginated, RecipeComment } from './models';

/** Aprecieri și comentarii (U6). */
@Injectable({ providedIn: 'root' })
export class SocialApi {
  private readonly http = inject(HttpClient);

  like(recipeId: string) {
    return this.http.put<LikeResult>(`/api/v1/recipes/${recipeId}/like`, {});
  }

  unlike(recipeId: string) {
    return this.http.delete<LikeResult>(`/api/v1/recipes/${recipeId}/like`);
  }

  /** Comentariile vizibile, cele mai noi primele. */
  comments(recipeId: string, page = 1, shareToken?: string) {
    let params = new HttpParams().set('page', page);
    if (shareToken) params = params.set('share', shareToken);
    return this.http.get<Paginated<RecipeComment>>(`/api/v1/recipes/${recipeId}/comments`, { params });
  }

  comment(recipeId: string, text: string) {
    return this.http.post<{ comment: RecipeComment }>(`/api/v1/recipes/${recipeId}/comments`, { text });
  }

  /** Doar autorul comentariului. */
  deleteComment(commentId: string) {
    return this.http.delete<void>(`/api/v1/comments/${commentId}`);
  }
}
