import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'subjects' },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/login/login.component').then((m) => m.LoginComponent)
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/register/register.component').then((m) => m.RegisterComponent)
  },
  {
    path: 'subjects',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/subjects/subjects.component').then((m) => m.SubjectsComponent)
  },
  {
    path: 'department',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/department/department.component').then((m) => m.DepartmentComponent)
  },
  {
    path: 'classes/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/add-students/add-students.component').then(
        (m) => m.AddStudentsComponent
      )
  },
  {
    path: 'classes/:classId/manage',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/add-students/add-students.component').then(
        (m) => m.AddStudentsComponent
      )
  },
  {
    path: 'classes/:classId/attendance',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/attendance/attendance.component').then((m) => m.AttendanceComponent)
  },
  {
    path: 'classes/:classId/history',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/history/history.component').then((m) => m.HistoryComponent)
  },
  { path: '**', redirectTo: 'subjects' }
];
