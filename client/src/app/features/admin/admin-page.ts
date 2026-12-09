import { Component, computed, inject, input } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';
import { AuditTab } from './audit-tab';
import { CatalogTab } from './catalog-tab';
import { UsersTab } from './users-tab';

/** Taburile panoului; cel activ stă în URL: ?tab=conturi|categorii|tehnici|ingrediente|jurnal */
const TABS = ['conturi', 'categorii', 'tehnici', 'ingrediente', 'jurnal'] as const;

/** Panoul administratorului (A1, A2, Q8). Doar pentru rolul ADMIN. */
@Component({
  selector: 'app-admin-page',
  imports: [MatTabsModule, UsersTab, CatalogTab, AuditTab],
  template: `
    <h1>Administrare</h1>
    <mat-tab-group mat-stretch-tabs="false" [selectedIndex]="tabIndex()" (selectedIndexChange)="selectTab($event)">
      <mat-tab label="Conturi">
        <ng-template matTabContent><div class="tab-body"><app-users-tab /></div></ng-template>
      </mat-tab>
      <mat-tab label="Categorii">
        <ng-template matTabContent><div class="tab-body"><app-catalog-tab kind="categories" /></div></ng-template>
      </mat-tab>
      <mat-tab label="Tehnici">
        <ng-template matTabContent><div class="tab-body"><app-catalog-tab kind="techniques" /></div></ng-template>
      </mat-tab>
      <mat-tab label="Ingrediente">
        <ng-template matTabContent><div class="tab-body"><app-catalog-tab kind="ingredients" /></div></ng-template>
      </mat-tab>
      <mat-tab label="Jurnal">
        <ng-template matTabContent><div class="tab-body"><app-audit-tab /></div></ng-template>
      </mat-tab>
    </mat-tab-group>
  `,
  styles: `
    .tab-body { padding-top: 16px; }
  `,
})
export class AdminPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly tab = input<string>();
  protected readonly tabIndex = computed(() => Math.max(0, TABS.indexOf(this.tab() as (typeof TABS)[number])));

  protected selectTab(index: number) {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { tab: TABS[index] }, replaceUrl: true });
  }
}
