import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ClassesService } from '../../core/classes.service';
import { Student } from '../../core/models';

function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

@Component({
  selector: 'app-attendance',
  imports: [FormsModule, RouterLink],
  templateUrl: './attendance.component.html'
})
export class AttendanceComponent {
  private classesApi = inject(ClassesService);
  private route = inject(ActivatedRoute);

  classId = Number(this.route.snapshot.paramMap.get('classId'));
  today = todayIso();

  loading = signal(true);
  errorMessage = signal('');
  students = signal<Student[]>([]);
  marks: Record<number, boolean | null> = {};
  alreadyTaken = signal(false);

  submitted = signal(false);
  results = signal<Student[]>([]);
  submitting = signal(false);

  constructor() {
    this.classesApi.getStudents(this.classId).subscribe({
      next: (res) => {
        this.students.set(res.students);
        res.students.forEach((s) => (this.marks[s.id] = null));
        this.classesApi.checkAttendance(this.classId, this.today).subscribe({
          next: (check) => {
            this.alreadyTaken.set(check.taken);
            check.records.forEach((r) => (this.marks[r.studentId] = r.present));
            this.loading.set(false);
          },
          error: () => this.loading.set(false)
        });
      },
      error: () => {
        this.errorMessage.set('Could not load students for this class');
        this.loading.set(false);
      }
    });
  }

  allMarked(): boolean {
    return this.students().every((s) => this.marks[s.id] !== null);
  }

  markAllPresent() {
    this.students().forEach((s) => (this.marks[s.id] = true));
  }

  submit() {
    const records = this.students().map((s) => ({ id: s.id, present: !!this.marks[s.id] }));
    this.submitting.set(true);
    this.classesApi.submitAttendance(this.classId, this.today, records).subscribe({
      next: (res) => {
        this.results.set(res.students);
        this.submitted.set(true);
        this.submitting.set(false);
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Could not save attendance');
      }
    });
  }

  badgeClass(consecutiveAbsences: number): string {
    if (consecutiveAbsences >= 7) return 'badge badge-critical';
    if (consecutiveAbsences >= 5) return 'badge badge-concern';
    if (consecutiveAbsences >= 3) return 'badge badge-warn';
    return '';
  }

  acknowledge(id: number) {
    this.classesApi.acknowledgeNotice(id).subscribe((res) => {
      this.results.update((rows) => rows.map((r) => (r.id === res.student.id ? res.student : r)));
    });
  }
}
