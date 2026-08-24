export interface User {
  id: number;
  name: string;
  username: string;
}

export interface ClassSummary {
  id: number;
  name: string;
  archived: boolean;
  studentCount: number;
  createdBy: string | null;
}

export interface DepartmentMember {
  id: number;
  name: string;
  username: string;
}

export interface Department {
  id: number;
  name: string;
  members: DepartmentMember[];
}

export interface Student {
  id: number;
  name: string;
  rollno: number;
  classId: number;
  noticeAcknowledged: boolean;
  presentCount: number;
  absentCount: number;
  consecutiveAbsences: number;
}

export interface AttendanceCheck {
  taken: boolean;
  records: { studentId: number; present: boolean }[];
}

export interface AttendanceHistory {
  students: { id: number; name: string; rollno: number }[];
  dates: string[];
  records: { studentId: number; date: string; present: boolean }[];
}
