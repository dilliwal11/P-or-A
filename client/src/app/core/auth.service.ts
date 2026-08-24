import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, firstValueFrom, of, tap } from 'rxjs';
import { Department, User } from './models';

interface MeResponse {
  user: User;
  department: Department;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);

  private readonly _currentUser = signal<User | null>(null);
  private readonly _department = signal<Department | null>(null);
  private readonly _initialized = signal(false);

  readonly currentUser = this._currentUser.asReadonly();
  readonly department = this._department.asReadonly();
  readonly initialized = this._initialized.asReadonly();
  readonly isAuthenticated = computed(() => this._currentUser() !== null);

  init(): Promise<void> {
    return firstValueFrom(
      this.http.get<MeResponse>('/api/auth/me').pipe(
        tap((res) => {
          this._currentUser.set(res.user);
          this._department.set(res.department);
        }),
        catchError(() => {
          this._currentUser.set(null);
          this._department.set(null);
          return of(null);
        })
      )
    ).then(() => {
      this._initialized.set(true);
    });
  }

  register(name: string, username: string, password: string, department: string) {
    return this.http.post<MeResponse>('/api/auth/register', { name, username, password, department }).pipe(
      tap((res) => {
        this._currentUser.set(res.user);
        this._department.set(res.department);
      })
    );
  }

  login(username: string, password: string) {
    return this.http.post<MeResponse>('/api/auth/login', { username, password }).pipe(
      tap((res) => {
        this._currentUser.set(res.user);
        this._department.set(res.department);
      })
    );
  }

  logout() {
    return this.http.post('/api/auth/logout', {}).pipe(
      tap(() => {
        this._currentUser.set(null);
        this._department.set(null);
      })
    );
  }

  setDepartment(department: Department) {
    this._department.set(department);
  }
}
