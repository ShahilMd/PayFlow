import { errorResponse, jsonResponse } from '../helpers.js';

export const healthPaths = {
  '/health': {
    get: {
      tags: ['Health'],
      summary: 'Check API liveness',
      description: 'Returns a simple success envelope when the API process is running.',
      operationId: 'getHealth',
      responses: {
        '200': jsonResponse('API is running', 'HealthResponse', {
          success: true,
          statusCode: 200,
          message: 'PayFlow API is running',
        }),
        '500': errorResponse('Unexpected server error'),
      },
    },
  },
};
