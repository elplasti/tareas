export enum Priority {
  URGENT = 'Urgente',
  PRIORITY = 'Prioritario',
  IMPORTANT = 'Importante',
  ORDINARY = 'Ordinaria',
}

export enum Role {
  BOSS = 'Jimena',
  EMPLOYEE = 'Juan Carlos',
}

export enum TaskStatus {
  PENDING = 'Pendiente',
  IN_PROGRESS = 'En Progreso',
  COMPLETED = 'Completada',
}

export interface Attachment {
  id: string;
  name: string;
  type: string;
  data: string; // Base64 string
}

export interface Comment {
  id: string;
  author: Role;
  text: string;
  timestamp: number;
  attachments?: Attachment[];
}

export interface Task {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  requestDate: string; // ISO String
  dueDate: string; // ISO String
  deliveryDate?: string; // ISO String
  status: TaskStatus;
  comments: Comment[];
  isArchived?: boolean;
  isDeleted?: boolean; // For Recycle Bin
  attachments?: Attachment[];
}

export enum NotificationType {
  NEW_TASK = 'Nueva Tarea',
  DUE_SOON = 'Vence Pronto',
  NEW_COMMENT = 'Nuevo Comentario',
  TASK_COMPLETED = 'Tarea Completada',
}

export interface Notification {
  id: string;
  taskId: string;
  type: NotificationType;
  message: string;
  recipientRole: Role;
  timestamp: number;
  read: boolean;
}