import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import type { Report, ReportInput } from './models';

/** Raportarea conținutului (U16). */
@Injectable({ providedIn: 'root' })
export class ReportsApi {
  private readonly http = inject(HttpClient);

  create(input: ReportInput) {
    return this.http.post<{ report: Report }>('/api/v1/reports', input);
  }
}
