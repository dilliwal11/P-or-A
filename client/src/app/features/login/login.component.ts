import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink],
  templateUrl: './login.component.html'
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  username = '';
  password = '';
  submitting = signal(false);
  errorMessage = signal('');

  submit() {
    this.errorMessage.set('');
    this.submitting.set(true);
    this.auth.login(this.username, this.password).subscribe({
      next: () => this.router.navigate(['/subjects']),
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err.error?.error || 'Login failed');
      }
    });
  }
}
