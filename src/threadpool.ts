// Imported first by the CLI, before any file is read: libuv sizes its thread pool on first use.
// The default of 4 threads caps parallel reads, which matters where each open is slow, as on
// Windows with an antivirus scanning every file. A value the user set is kept.
process.env.UV_THREADPOOL_SIZE ??= '16';
