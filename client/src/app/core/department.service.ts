import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Department } from './models';

@Injectable({ providedIn: 'root' })
export class DepartmentService {
  private http = inject(HttpClient);

  get() {
    return this.http.get<{ department: Department }>('/api/department');
  }

  rename(name: string) {
    return this.http.patch<{ department: Department }>('/api/department', { name });
  }

  switchTo(name: string) {
    return this.http.post<{ department: Department }>('/api/department/switch', { name });
  }
}
