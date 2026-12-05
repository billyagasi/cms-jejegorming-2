import { AppRepository } from './repository';
import { LocalRepository } from './local-repository';
import { ApiRepository } from './api-repository';
import { customerByEmail } from './customers';

/**
 * Factory repository — dipilih via VITE_DATA_SOURCE.
 * - "local" (default Phase 1): localStorage
 * - "api" (Phase 2): Golang Gin REST + SSE
 */

const dataSource = (import.meta.env.VITE_DATA_SOURCE as string) || 'local';
const apiUrl = (import.meta.env.VITE_API_URL as string) || 'http://localhost:8080';

let repositoryInstance: AppRepository | null = null;

export function getRepository(): AppRepository {
  if (!repositoryInstance) {
    repositoryInstance = dataSource === 'api' ? new ApiRepository(apiUrl) : new LocalRepository();
  }
  return repositoryInstance;
}

/** Reset & regenerasi data dummy demo (hanya efektif pada LocalRepository). */
export function resetDemoData(): void {
  if (repositoryInstance instanceof LocalRepository) {
    repositoryInstance.resetDemoData();
  }
}

export type { AppRepository };

export function localOperations() {
  const repository = getRepository();
  if (!(repository instanceof LocalRepository)) throw new Error('Modul ini tersedia pada penyimpanan lokal tahap 1.');
  return repository;
}

export function findVerifiedCustomer(email: string) {
  const repository = getRepository();
  return repository instanceof LocalRepository ? repository.findVerifiedCustomer(email) : customerByEmail(email);
}
