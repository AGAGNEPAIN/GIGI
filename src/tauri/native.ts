/** Native capability interfaces. Each has a web implementation (web.ts); Tauri replaces them in phase 6. */

export type NotificationPermission = 'granted' | 'denied' | 'not-requested';

export interface Notifications {
  permission(): Promise<NotificationPermission>;
  /** Call only after explaining the request to the user. The web build needs none and answers 'granted'. */
  requestPermission(): Promise<NotificationPermission>;
  scheduleMonthlyReminder(dayOfMonth: number, message: string): Promise<void>;
  cancelReminder(): Promise<void>;
}

export interface AppLock {
  isEnabled(): Promise<boolean>;
  enable(): Promise<void>;
  disable(): Promise<void>;
  /** True when the user is authenticated (simulated on the web). */
  unlock(): Promise<boolean>;
}

export interface FileSharing {
  /** Offers the file to the user (download on the web, native share sheet on mobile). */
  exportFile(name: string, content: string, mimeType: string): Promise<void>;
  /** Opens a picker and returns the text content, or undefined if cancelled. */
  importFile(accept: string): Promise<{ name: string; content: string } | undefined>;
  /** Opens a picker and returns the raw file (for .xlsx, which is binary), or undefined if cancelled. */
  pickFile(accept: string): Promise<{ name: string; data: Blob } | undefined>;
}

export interface NativeServices {
  notifications: Notifications;
  lock: AppLock;
  sharing: FileSharing;
}
