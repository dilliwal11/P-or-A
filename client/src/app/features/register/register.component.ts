import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink],
  templateUrl: './register.component.html'
})
export class RegisterComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  name = '';
  username = '';
  password = '';
  department = '';
  submitting = signal(false);
  errorMessage = signal('');

  submit() {
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.register(this.name, this.username, this.password, this.department).subscribe({
      next: () => this.router.navigate(['/subjects']),
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Registration failed');
      }
    });
  }
}
