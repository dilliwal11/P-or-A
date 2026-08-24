import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AttendanceCheck, AttendanceHistory, ClassSummary, Student } from './models';

interface RosterResult {
  inserted: number;
  skipped: number;
  truncated: boolean;
  students: Student[];
}

@Injectable({ providedIn: 'root' })
export class ClassesService {
  private http = inject(HttpClient);

  // ---- classes ----

  getClass(classId: number) {
    return this.http.get<{ class: ClassSummary }>(`/api/classes/${classId}`);
  }

  getClasses(includeArchived = false) {
    return this.http.get<{ classes: ClassSummary[] }>('/api/classes', {
      params: includeArchived ? { includeArchived: 'true' } : {}
    });
  }

  createClass(name: string) {
    return this.http.post<{ class: ClassSummary }>('/api/classes', { name });
  }

  renameClass(classId: number, name: string) {
    return this.http.patch<{ class: ClassSummary }>(`/api/classes/${classId}`, { name });
  }

  setArchived(classId: number, archived: boolean) {
    return this.http.patch<{ class: ClassSummary }>(`/api/classes/${classId}`, { archived });
  }

  deleteClass(classId: number) {
    return this.http.delete<{ ok: true }>(`/api/classes/${classId}`);
  }

  // ---- roster ----

  getStudents(classId: number) {
    return this.http.get<{ students: Student[] }>(`/api/classes/${classId}/students`);
  }

  addStudents(classId: number, students: { name: string; rollno: number }[]) {
    return this.http.post<RosterResult>(`/api/classes/${classId}/students`, { students });
  }

  importCsv(classId: number, file: File) {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<RosterResult>(`/api/classes/${classId}/students/import`, form);
  }

  exportCsvUrl(classId: number) {
    return `/api/classes/${classId}/students/export`;
  }

  updateStudent(studentId: number, patch: { name?: string; rollno?: number }) {
    return this.http.patch<{ student: Student }>(`/api/students/${studentId}`, patch);
  }

  deleteStudent(studentId: number) {
    return this.http.delete<{ ok: true }>(`/api/students/${studentId}`);
  }

  acknowledgeNotice(studentId: number) {
    return this.http.post<{ student: Student }>(`/api/students/${studentId}/acknowledge`, {});
  }

  // ---- attendance ----

  checkAttendance(classId: number, date: string) {
    return this.http.get<AttendanceCheck>(`/api/classes/${classId}/attendance`, { params: { date } });
  }

  submitAttendance(classId: number, date: string, records: { id: number; present: boolean }[]) {
    return this.http.post<{ students: Student[] }>(`/api/classes/${classId}/attendance`, {
      date,
      records
    });
  }

  getHistory(classId: number) {
    return this.http.get<AttendanceHistory>(`/api/classes/${classId}/attendance/history`);
  }
}
