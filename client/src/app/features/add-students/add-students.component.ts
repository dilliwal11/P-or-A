import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ClassesService } from '../../core/classes.service';
import { Student } from '../../core/models';

interface DraftRow {
  name: string;
  rollno: number | null;
}

const MAX_ROWS_PER_BATCH = 200;

@Component({
  selector: 'app-add-students',
  imports: [FormsModule, RouterLink],
  templateUrl: './add-students.component.html'
})
export class AddStudentsComponent {
  private classesApi = inject(ClassesService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  classId = Number(this.route.snapshot.paramMap.get('classId')) || null;
  isNewClass = this.classId === null;

  className = '';
  loading = signal(!this.isNewClass);
  errorMessage = signal('');
  infoMessage = signal('');

  // roster management (existing class only)
  roster = signal<Student[]>([]);
  editingId = signal<number | null>(null);
  editDraft: DraftRow = { name: '', rollno: null };

  // add students
  mode = signal<'manual' | 'csv'>('manual');
  count: number | null = null;
  rowCapMessage = signal('');
  rows = signal<DraftRow[]>([]);
  exportAfterSave = false;
  csvFile: File | null = null;
  submitting = signal(false);

  constructor() {
    if (this.isNewClass) return;
    this.load();
  }

  load() {
    if (!this.classId) return;
    this.loading.set(true);
    this.classesApi.getClass(this.classId).subscribe({
      next: (res) => (this.className = res.class.name),
      error: () => this.errorMessage.set('Could not load class')
    });
    this.classesApi.getStudents(this.classId).subscribe({
      next: (res) => {
        this.roster.set(res.students);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load roster');
        this.loading.set(false);
      }
    });
  }

  createClass() {
    const name = this.className.trim();
    if (!name) {
      this.errorMessage.set('Class name is required');
      return;
    }
    this.submitting.set(true);
    this.classesApi.createClass(name).subscribe({
      next: (res) => this.router.navigate(['/classes', res.class.id, 'manage']),
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Could not create class');
      }
    });
  }

  // ---- existing roster ----

  startEdit(s: Student) {
    this.editingId.set(s.id);
    this.editDraft = { name: s.name, rollno: s.rollno };
  }

  cancelEdit() {
    this.editingId.set(null);
  }

  saveEdit(s: Student) {
    const name = this.editDraft.name.trim();
    const rollno = Number(this.editDraft.rollno);
    if (!name || !Number.isInteger(rollno) || rollno <= 0) {
      this.errorMessage.set('Name and a positive roll number are required');
      return;
    }
    this.classesApi.updateStudent(s.id, { name, rollno }).subscribe({
      next: () => {
        this.editingId.set(null);
        this.load();
      },
      error: (err) => this.errorMessage.set(err.error?.error || 'Could not update student')
    });
  }

  removeStudent(s: Student) {
    if (!confirm(`Remove ${s.name} from this class? Their attendance history will be deleted too.`)) {
      return;
    }
    this.classesApi.deleteStudent(s.id).subscribe({
      next: () => this.load(),
      error: (err) => this.errorMessage.set(err.error?.error || 'Could not remove student')
    });
  }

  // ---- add more students ----

  generateRows() {
    const requested = Math.max(0, Number(this.count) || 0);
    const n = Math.min(MAX_ROWS_PER_BATCH, requested);
    this.rowCapMessage.set(
      requested > MAX_ROWS_PER_BATCH
        ? `Capped at ${MAX_ROWS_PER_BATCH} students per batch — showing ${MAX_ROWS_PER_BATCH} rows. Add the rest in a second batch.`
        : ''
    );
    this.rows.set(Array.from({ length: n }, () => ({ name: '', rollno: null })));
  }

  onFileChange(event: Event) {
    const input = event.target as HTMLInputElement;
    this.csvFile = input.files?.[0] || null;
  }

  submitManual() {
    this.errorMessage.set('');
    this.infoMessage.set('');
    if (!this.classId) return;

    const problems: string[] = [];
    const roster: { name: string; rollno: number }[] = [];
    this.rows().forEach((r, i) => {
      const name = r.name.trim();
      const hasRollno = r.rollno !== null && r.rollno !== undefined && String(r.rollno).trim() !== '';
      if (!name && !hasRollno) return; // fully blank row, fine to skip
      const rollno = Number(r.rollno);
      if (!name || !hasRollno || !Number.isInteger(rollno) || rollno <= 0) {
        problems.push(`Row ${i + 1}: needs both a name and a positive whole-number roll number`);
        return;
      }
      roster.push({ name, rollno });
    });

    if (problems.length > 0) {
      this.errorMessage.set(problems.join('; '));
      return;
    }
    if (roster.length === 0) {
      this.errorMessage.set('Add at least one student with a name and roll number');
      return;
    }

    this.submitting.set(true);
    this.classesApi.addStudents(this.classId, roster).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.rows.set([]);
        this.count = null;
        if (this.exportAfterSave) {
          window.open(this.classesApi.exportCsvUrl(this.classId!), '_blank');
        }
        this.infoMessage.set(this.summarizeResult(res.inserted, res.skipped));
        this.load();
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Could not save students');
      }
    });
  }

  submitCsv() {
    this.errorMessage.set('');
    this.infoMessage.set('');
    if (!this.classId) return;
    if (!this.csvFile) {
      this.errorMessage.set('Choose a CSV file (columns: name, rollno)');
      return;
    }

    this.submitting.set(true);
    this.classesApi.importCsv(this.classId, this.csvFile).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.csvFile = null;
        this.infoMessage.set(this.summarizeResult(res.inserted, res.skipped, res.truncated));
        this.load();
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Could not import CSV');
      }
    });
  }

  private summarizeResult(inserted: number, skipped: number, truncated = false): string {
    let msg = `Added ${inserted} student${inserted === 1 ? '' : 's'}.`;
    if (skipped > 0) {
      msg += ` ${skipped} skipped (roll number already used in this class).`;
    }
    if (truncated) {
      msg += ` Only the first ${MAX_ROWS_PER_BATCH} rows were processed — import the rest separately.`;
    }
    return msg;
  }
}
