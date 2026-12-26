import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../services/database.service';
import { TransformService } from 'src/constants/transformation/transform-service';
import {
  AttendanceEventData,
  validateRequired,
  validateString,
  validateDate,
  ValidationError,
} from '../types';

@Injectable()
export class AttendanceHandler {
  constructor(
    private readonly dbService: DatabaseService,
    private transformService: TransformService,
  ) {}

  async handleAttendanceUpsert(data: AttendanceEventData): Promise<any> {
    try {
      // Validate required fields
      validateString(data.userId, 'userId');
      validateString(data.tenantId, 'tenantId');
      validateString(data.attendanceDate, 'attendanceDate');
      validateString(data.attendance, 'attendance');
      validateDate(data.attendanceDate, 'attendanceDate');

      // Use new AttendanceTracker transformation
      const { attendanceData, dayColumn, attendanceValue } =
        await this.transformService.transformAttendanceData(data);
      return await this.dbService.upsertAttendanceTracker(
        attendanceData,
        dayColumn,
        attendanceValue,
      );
    } catch (error) {
      if (error instanceof ValidationError) {
        console.error(
          'Validation failed in handleAttendanceUpsert:',
          error.message,
        );
        throw new Error(`Validation failed: ${error.message}`);
      }
      console.error('Error handling attendance upsert:', error);
      throw error;
    }
  }

  /**
   * Clears one day of attendance. Needs userId, tenantId, attendanceDate and
   * (for cohort/event attendance) contextId; otherwise the event is skipped,
   * so a delete can never wipe a user's whole attendance.
   */
  async handleAttendanceDelete(data: any): Promise<any> {
    if (!data?.userId || !data?.tenantId || !data?.attendanceDate) {
      console.warn(
        'ATTENDANCE_DELETED without userId, tenantId and attendanceDate; skipped',
      );
      return;
    }
    try {
      const { attendanceData, dayColumn } =
        await this.transformService.transformAttendanceData(data);
      return await this.dbService.clearAttendanceDay(attendanceData, dayColumn);
    } catch (error) {
      console.error('Error handling attendance delete:', error);
      throw error;
    }
  }
}
