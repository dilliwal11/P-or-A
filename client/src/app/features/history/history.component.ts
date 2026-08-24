import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ClassesService } from '../../core/classes.service';
import { AttendanceHistory } from '../../core/models';

const MAX_DATES_SHOWN = 30;

@Component({
  selector: 'app-history',
  imports: [RouterLink],
  templateUrl: './history.component.html'
})
export class HistoryComponent {
  private classesApi = inject(ClassesService);
  private route = inject(ActivatedRoute);

  classId = Number(this.route.snapshot.paramMap.get('classId'));

  loading = signal(true);
  errorMessage = signal('');
  history = signal<AttendanceHistory | null>(null);
  private cellLookup = new Map<string, boolean>();

  constructor() {
    this.classesApi.getHistory(this.classId).subscribe({
      next: (res) => {
        this.history.set(res);
        res.records.forEach((r) => this.cellLookup.set(`${r.studentId}|${r.date}`, r.present));
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load attendance history');
        this.loading.set(false);
      }
    });
  }

  visibleDates(): string[] {
    return (this.history()?.dates || []).slice(0, MAX_DATES_SHOWN);
  }

  hiddenDateCount(): number {
    const total = this.history()?.dates.length || 0;
    return Math.max(0, total - MAX_DATES_SHOWN);
  }

  cell(studentId: number, date: string): boolean | undefined {
    return this.cellLookup.get(`${studentId}|${date}`);
  }
}
