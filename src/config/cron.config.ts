import { registerAs } from '@nestjs/config';

export interface LevelMapping {
  channels: Record<string, Array<string | null>>;
  frameworks: Record<string, Array<string | null>>;
}

// Default when CONTENT_LEVEL_MAPPING is empty: the Second Chance Program (SCP)
// content, which Aurora keeps (grade, board, medium, subject).
export const DEFAULT_LEVEL_MAPPING: LevelMapping = {
  channels: { 'scp-channel': ['se_gradeLevels', 'se_boards', 'se_mediums', 'se_subjects'] },
  frameworks: { 'scp-framework': ['gradeLevel', 'board', 'medium', 'subject'] },
};

export function parseLevelMapping(raw?: string): LevelMapping {
  if (!raw || !raw.trim()) return DEFAULT_LEVEL_MAPPING;
  try {
    const parsed = JSON.parse(raw);
    return {
      channels: parsed?.channels && typeof parsed.channels === 'object' ? parsed.channels : {},
      frameworks: parsed?.frameworks && typeof parsed.frameworks === 'object' ? parsed.frameworks : {},
    };
  } catch {
    // eslint-disable-next-line no-console
    console.error('CONTENT_LEVEL_MAPPING is not valid JSON; using the default (SCP) mapping.');
    return DEFAULT_LEVEL_MAPPING;
  }
}

export default registerAs('cron', () => ({
  // Cron job schedule - runs at 12 PM daily
  schedule: process.env.CRON_SCHEDULE || '0 12 * * *',
  
  // Content search API (Sunbird composite search, reached through the Aurora gateway).
  // There are no default URLs: if a URL is not set, the related content sync is skipped.
  externalApi: {
    // Base for composite search: the Aurora middleware (API gateway) URL
    baseUrl: process.env.MIDDLEWARE_SERVICE_BASE_URL || '',
    endpoint: process.env.EXTERNAL_API_ENDPOINT || 'action/composite/v3/search',
    timeout: parseInt(process.env.EXTERNAL_API_TIMEOUT || '30000'), // 30 seconds

    // Bases for hierarchy APIs (no auth required): Sunbird content and assessment services
    contentBaseUrl: process.env.CONTENT_BASE_URL || '',
    assessmentBaseUrl: process.env.ASSESSMENT_BASE_URL || '',
  },

  // Which hierarchy fields fill the Level1-4 columns of Course and QuestionSet.
  // JSON, keyed by course channel and by question-set framework, each value a list of
  // up to 4 field names (use null to leave a level empty). Example:
  // {"channels":{"my-channel":["se_domains","se_subDomains","se_subjects",null]},
  //  "frameworks":{"my-framework":["domain","subDomain","subject",null]}}
  // Channels/frameworks not listed get empty levels. Empty = DEFAULT_LEVEL_MAPPING (SCP).
  levelMapping: parseLevelMapping(process.env.CONTENT_LEVEL_MAPPING),
  
  // Data fetching configuration
  dataTypes: {
    course: {
      primaryCategory: 'Course',
      fields: [
        'identifier', 'name', 'author', 'primaryCategory', 'channel', 'status',
        'contentType', 'contentLanguage', 'se_domains', 'se_subDomains', 'se_subjects',
        'targetAgeGroup', 'audience', 'program', 'keywords', 'description',
        'createdBy', 'lastPublishedOn', 'childNodes', 'appIcon', 'posterImage', 'createdOn', 'mimeType'
      ]
    },
    questionSet: {
      primaryCategory: 'Practice Question Set',
      fields: [
        'identifier', 'name', 'childNodes', 'createdOn', 'program', 
        'assessmentType', 'contentLanguage', 'domain', 'subDomain', 'subject', 'status'
      ]
    },
    content: {
      primaryCategory: ['Learning Resource', 'Story', 'Activity', 'Interactive'],
      fields: [
        'identifier', 'name', 'author', 'primaryCategory', 'channel', 'status',
        'contentType', 'contentLanguage', 'se_domains', 'se_subDomains', 'se_subjects',
        'targetAgeGroup', 'audience', 'program', 'keywords', 'description',
        'createdBy', 'lastPublishedOn', 'childNodes', 'createdOn', 'mimeType'
      ]
    }
  },
  
  // Date filtering configuration
  dateFilter: {
    useCurrentDate: process.env.CRON_USE_CURRENT_DATE !== 'false', // Default: true
    customDate: process.env.CRON_CUSTOM_DATE || null, // Override with specific date if needed
  },
  
  // Logging configuration
  enableDetailedLogging: process.env.CRON_ENABLE_DETAILED_LOGGING === 'true',
  logApiResponses: process.env.CRON_LOG_API_RESPONSES === 'true',
}));
