import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../services/database.service';
import { TransformService } from 'src/constants/transformation/transform-service';

@Injectable()
export class CohortHandler {
  constructor(
    private readonly dbService: DatabaseService,
    private transformService: TransformService,
  ) {}

  async handleCohortUpsert(data: any) {
    try {
      const transformedData = await this.transformService.transformCohortData(data);
      return this.dbService.saveCohortData(transformedData);
    } catch (error) {
      console.error('Error handling cohort upsert:', error);
      throw error;
    }
  }

  async handleCohortDelete(data: any) {
    try {
      // Delete by ID only; the event also carries fields like deletedAt
      if (!data?.cohortId) {
        console.warn('COHORT_DELETED without cohortId; skipped');
        return;
      }
      return this.dbService.deleteCohortById(data.cohortId);
    } catch (error) {
      console.error('Error handling cohort delete:', error);
      throw error;
    }
  }

} 