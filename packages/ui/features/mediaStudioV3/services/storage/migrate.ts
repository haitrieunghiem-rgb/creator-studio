/**
 * Storage migration runner (service-level).
 */
import {
	migrations,
	runStorageMigrations,
} from "@v3/services/storage/migrations";

export async function ensureStorageMigrations({
	migrationsPromise,
	setMigrationsPromise,
}: {
	migrationsPromise: Promise<void> | null;
	setMigrationsPromise: (promise: Promise<void>) => void;
}): Promise<void> {
	if (migrationsPromise) {
		await migrationsPromise;
		return;
	}

	const promise = runStorageMigrations({ migrations }).then(() => undefined);
	setMigrationsPromise(promise);
	await promise;
}
