import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ClassesService } from '../../core/classes.service';
import { ClassSummary } from '../../core/models';

@Component({
  selector: 'app-subjects',
  imports: [FormsModule, RouterLink],
  templateUrl: './subjects.component.html'
})
export class SubjectsComponent {
  private classes = inject(ClassesService);

  allClasses = signal<ClassSummary[]>([]);
  showArchived = signal(false);
  loading = signal(true);
  errorMessage = signal('');
  renamingId = signal<number | null>(null);
  renameDraft = '';

  visibleClasses() {
    const all = this.allClasses();
    return this.showArchived() ? all : all.filter((c) => !c.archived);
  }

  constructor() {
    this.load();
  }

  load() {
    this.loading.set(true);
    this.classes.getClasses(true).subscribe({
      next: (res) => {
        this.allClasses.set(res.classes);
        this.loading.set(false);
      },
      error: () => {
        this.errorMessage.set('Could not load your classes');
        this.loading.set(false);
      }
    });
  }

  startRename(c: ClassSummary) {
    this.renamingId.set(c.id);
    this.renameDraft = c.name;
  }

  cancelRename() {
    this.renamingId.set(null);
  }

  saveRename(c: ClassSummary) {
    const name = this.renameDraft.trim();
    if (!name || name === c.name) {
      this.renamingId.set(null);
      return;
    }
    this.classes.renameClass(c.id, name).subscribe({
      next: () => {
        this.renamingId.set(null);
        this.load();
      },
      error: (err) => this.errorMessage.set(err.error?.error || 'Could not rename class')
    });
  }

  toggleArchive(c: ClassSummary) {
    this.classes.setArchived(c.id, !c.archived).subscribe({
      next: () => this.load(),
      error: (err) => this.errorMessage.set(err.error?.error || 'Could not update class')
    });
  }

  remove(c: ClassSummary) {
    if (!confirm(`Delete "${c.name}" and all its students and attendance history? This can't be undone.`)) {
      return;
    }
    this.classes.deleteClass(c.id).subscribe({
      next: () => this.load(),
      error: (err) => this.errorMessage.set(err.error?.error || 'Could not delete class')
    });
  }
}
