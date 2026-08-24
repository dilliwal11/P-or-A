import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { DepartmentService } from '../../core/department.service';
import { DepartmentMember, User } from '../../core/models';

@Component({
  selector: 'app-department',
  imports: [FormsModule, RouterLink],
  templateUrl: './department.component.html'
})
export class DepartmentComponent {
  private auth = inject(AuthService);
  private departmentApi = inject(DepartmentService);

  department = this.auth.department;
  currentUser = this.auth.currentUser;

  renaming = signal(false);
  renameDraft = '';

  switching = signal(false);
  switchDraft = '';
  switchConfirming = signal(false);

  errorMessage = signal('');
  infoMessage = signal('');
  submitting = signal(false);

  isMe(member: DepartmentMember, user: User | null): boolean {
    return !!user && member.id === user.id;
  }

  startRename() {
    this.renaming.set(true);
    this.renameDraft = this.department()?.name || '';
    this.errorMessage.set('');
  }

  cancelRename() {
    this.renaming.set(false);
  }

  saveRename() {
    const name = this.renameDraft.trim();
    if (!name) return;
    this.submitting.set(true);
    this.departmentApi.rename(name).subscribe({
      next: (res) => {
        this.auth.setDepartment(res.department);
        this.renaming.set(false);
        this.submitting.set(false);
        this.infoMessage.set('Department renamed. Everyone in it now sees the new name.');
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Could not rename department');
      }
    });
  }

  startSwitch() {
    this.switching.set(true);
    this.switchDraft = '';
    this.switchConfirming.set(false);
    this.errorMessage.set('');
  }

  cancelSwitch() {
    this.switching.set(false);
    this.switchConfirming.set(false);
  }

  confirmSwitch() {
    if (!this.switchDraft.trim()) return;
    this.switchConfirming.set(true);
  }

  doSwitch() {
    const name = this.switchDraft.trim();
    if (!name) return;
    this.submitting.set(true);
    this.departmentApi.switchTo(name).subscribe({
      next: (res) => {
        this.auth.setDepartment(res.department);
        this.switching.set(false);
        this.switchConfirming.set(false);
        this.submitting.set(false);
        this.infoMessage.set(`You're now in "${res.department.name}". Your classes list reflects this department.`);
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Could not switch department');
      }
    });
  }
}
