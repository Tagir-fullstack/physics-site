export type TeacherStudent = { userId: string; lastName: string; firstName: string; group: string; variantNumber: number | null; liteUntil: string | null; accountAvailable: boolean }
export type TeacherStudentsPage = { students: TeacherStudent[]; groups: string[]; total: number; hasMore: boolean }
