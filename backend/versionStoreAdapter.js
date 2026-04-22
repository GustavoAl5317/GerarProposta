'use strict';

/**
 * Versionamento: SQLite (padrão) ou Postgres/Supabase (VERSIONS_DB=postgres).
 */

const usePostgres = String(process.env.VERSIONS_DB || '').toLowerCase() === 'postgres';

module.exports = usePostgres ? require('./store') : require('./storeVersionsSqlite');
