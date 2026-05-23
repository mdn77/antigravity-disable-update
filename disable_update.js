/**
 * disable_update.js — Отключение автообновления Antigravity
 *
 * Зачем: gate.antig.ru (и аналогичные шлюзы авторизации) могут не поддерживать
 * новые версии language_server.exe. При обновлении Antigravity токен авторизации
 * отклоняется с ошибкой "failed to fetch user info: 401 Unauthorized".
 * Этот скрипт блокирует автообновление, чтобы вы оставались на рабочей версии.
 *
 * Использование:
 *   node disable_update.js              — Отключить автообновление
 *   node disable_update.js --restore    — Восстановить автообновление из бэкапа
 *   node disable_update.js --status     — Проверить текущий статус
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const os = require('os');

// ============================================================================
// Конфигурация
// ============================================================================

// Фрагмент кода, по которому определяем, что автообновление уже отключено
const PATCH_MARKER = '// [PATCHED] Автообновление отключено';

// Код-заглушка для updater.js (заменяет тело initAutoUpdater)
const PATCHED_INIT_BODY = `
    ${PATCH_MARKER}
    electron_updater_1.autoUpdater.autoDownload = false;
    electron_updater_1.autoUpdater.autoInstallOnAppQuit = false;
    electron_updater_1.autoUpdater.on('checking-for-update', () => {});
    electron_updater_1.autoUpdater.on('update-available', () => {
        broadcastState({ type: 'idle' });
    });
    electron_updater_1.autoUpdater.on('update-not-available', () => {
        broadcastState({ type: 'idle' });
    });
    electron_updater_1.autoUpdater.on('download-progress', () => {});
    electron_updater_1.autoUpdater.on('update-downloaded', () => {});
    electron_updater_1.autoUpdater.on('error', () => {});
`;

// ============================================================================
// Утилиты
// ============================================================================

/**
 * Поиск папки resources в зависимости от ОС
 */
function findResourcesDir() {
    const platform = process.platform;
    const possiblePaths = [];

    if (platform === 'win32') {
        possiblePaths.push(
            path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Antigravity', 'resources'),
            path.join('C:', 'Program Files', 'Antigravity', 'resources'),
            path.join('C:', 'Program Files (x86)', 'Antigravity', 'resources')
        );
    } else if (platform === 'darwin') {
        possiblePaths.push('/Applications/Antigravity.app/Contents/Resources');
    } else {
        possiblePaths.push(
            '/opt/Antigravity/resources',
            '/usr/lib/antigravity/resources',
            path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources')
        );
    }

    for (const p of possiblePaths) {
        if (fs.existsSync(path.join(p, 'app.asar'))) {
            return p;
        }
    }
    return null;
}

/**
 * Путь к кэшу скачанных обновлений
 */
function getUpdateCacheDir() {
    if (process.platform === 'win32') {
        return path.join(process.env.LOCALAPPDATA || '', 'antigravity-updater');
    } else if (process.platform === 'darwin') {
        return path.join(os.homedir(), 'Library', 'Caches', 'antigravity-updater');
    } else {
        return path.join(os.homedir(), '.cache', 'antigravity-updater');
    }
}

/**
 * Извлечение app.asar во временную папку
 */
function extractAsar(asarPath, extractDir) {
    console.log('  Распаковка app.asar...');
    execSync(`npx -y @electron/asar extract "${asarPath}" "${extractDir}"`, { stdio: 'pipe' });
}

/**
 * Сборка app.asar из временной папки
 */
function packAsar(extractDir, asarPath) {
    console.log('  Сборка app.asar...');
    execSync(`npx -y @electron/asar pack "${extractDir}" "${asarPath}"`, { stdio: 'pipe' });
}

// ============================================================================
// Основные функции
// ============================================================================

/**
 * Патчинг updater.js — отключение автообновления
 */
function patchUpdaterJs(updaterPath) {
    let code = fs.readFileSync(updaterPath, 'utf8');

    // Проверяем, не применён ли уже патч
    if (code.includes(PATCH_MARKER)) {
        console.log('  ⚠ Патч уже применён, пропуск.');
        return false;
    }

    // Заменяем тело функции initAutoUpdater:
    // Ищем от "autoUpdater.autoDownload" до конца блока setTimeout/setInterval
    const initStartPattern = /electron_updater_1\.autoUpdater\.autoDownload\s*=\s*true;/;
    const initEndPattern = /},\s*INITIAL_CHECK_DELAY_MS\);/;

    const startMatch = initStartPattern.exec(code);
    const endMatch = initEndPattern.exec(code);

    if (!startMatch || !endMatch) {
        console.error('  ✗ Не удалось найти блок автообновления в updater.js');
        console.error('    Возможно, структура файла изменилась в этой версии.');
        return false;
    }

    const before = code.substring(0, startMatch.index);
    const after = code.substring(endMatch.index + endMatch[0].length);
    code = before + PATCHED_INIT_BODY + after;

    // Заменяем тело функции checkForUpdates — делаем пустой
    code = code.replace(
        /function checkForUpdates\(isManual\s*=\s*false\)\s*\{[^}]*autoUpdater\.checkForUpdates[^}]*\}/,
        'function checkForUpdates(isManual = false) {\n    // Проверка обновлений заблокирована\n}'
    );

    // Заменяем тело функции quitAndInstall — делаем пустой
    code = code.replace(
        /function quitAndInstall\(\)\s*\{[^}]*autoUpdater\.quitAndInstall[^}]*\}/,
        'function quitAndInstall() {\n    // Установка обновлений заблокирована\n}'
    );

    fs.writeFileSync(updaterPath, code, 'utf8');
    console.log('  ✓ updater.js пропатчен — автообновление отключено');
    return true;
}

/**
 * Главная функция: отключение автообновления
 */
function disableUpdate() {
    console.log('');
    console.log('╔══════════════════════════════════════════════════════╗');
    console.log('║   Отключение автообновления Antigravity              ║');
    console.log('╚══════════════════════════════════════════════════════╝');
    console.log('');

    // Шаг 1: Поиск установки
    const resourcesDir = findResourcesDir();
    if (!resourcesDir) {
        console.error('✗ Antigravity не найден! Убедитесь, что программа установлена.');
        process.exit(1);
    }
    console.log(`Путь: ${resourcesDir}`);

    const asarPath = path.join(resourcesDir, 'app.asar');
    const backupPath = path.join(resourcesDir, 'app.asar.update-backup');
    const extractDir = path.join(resourcesDir, '_update_patch_temp');

    // Шаг 2: Бэкап
    if (!fs.existsSync(backupPath)) {
        console.log('[1/4] Создание резервной копии...');
        fs.copyFileSync(asarPath, backupPath);
        console.log(`  ✓ Бэкап: ${backupPath}`);
    } else {
        console.log('[1/4] Бэкап уже существует, пропуск.');
    }

    // Шаг 3: Извлечение и патчинг
    console.log('[2/4] Извлечение app.asar...');
    try {
        extractAsar(asarPath, extractDir);
    } catch (e) {
        console.error('✗ Ошибка распаковки:', e.message);
        process.exit(1);
    }

    console.log('[3/4] Патчинг updater.js...');
    const updaterPath = path.join(extractDir, 'dist', 'updater.js');
    if (!fs.existsSync(updaterPath)) {
        console.error('✗ Файл updater.js не найден в app.asar!');
        fs.rmSync(extractDir, { recursive: true, force: true });
        process.exit(1);
    }
    patchUpdaterJs(updaterPath);

    // Шаг 4: Сборка
    console.log('[4/4] Сборка app.asar...');
    try {
        packAsar(extractDir, asarPath);
    } catch (e) {
        console.error('✗ Ошибка сборки:', e.message);
        process.exit(1);
    }

    // Очистка временных файлов
    fs.rmSync(extractDir, { recursive: true, force: true });

    // Удаление кэша скачанных обновлений
    const cacheDir = getUpdateCacheDir();
    if (fs.existsSync(cacheDir)) {
        fs.rmSync(cacheDir, { recursive: true, force: true });
        console.log(`  ✓ Кэш обновлений удалён: ${cacheDir}`);
    }

    console.log('');
    console.log('══════════════════════════════════════════════════════');
    console.log('  ✓ Автообновление успешно отключено!');
    console.log('  Перезапустите Antigravity для применения изменений.');
    console.log('  Кнопка "Restart to Update" больше не появится.');
    console.log('══════════════════════════════════════════════════════');
    console.log('');
    console.log('  Для восстановления: node disable_update.js --restore');
    console.log('');
}

/**
 * Восстановление автообновления из бэкапа
 */
function restoreUpdate() {
    console.log('');
    console.log('Восстановление автообновления...');

    const resourcesDir = findResourcesDir();
    if (!resourcesDir) {
        console.error('✗ Antigravity не найден!');
        process.exit(1);
    }

    const asarPath = path.join(resourcesDir, 'app.asar');
    const backupPath = path.join(resourcesDir, 'app.asar.update-backup');

    if (!fs.existsSync(backupPath)) {
        console.error('✗ Бэкап не найден! Восстановление невозможно.');
        process.exit(1);
    }

    fs.copyFileSync(backupPath, asarPath);
    console.log('✓ app.asar восстановлен из бэкапа.');
    console.log('  Перезапустите Antigravity для применения.');
    console.log('');
}

/**
 * Проверка текущего статуса автообновления
 */
function checkStatus() {
    console.log('');
    console.log('Проверка статуса автообновления...');

    const resourcesDir = findResourcesDir();
    if (!resourcesDir) {
        console.error('✗ Antigravity не найден!');
        process.exit(1);
    }

    const asarPath = path.join(resourcesDir, 'app.asar');
    const backupPath = path.join(resourcesDir, 'app.asar.update-backup');
    const extractDir = path.join(resourcesDir, '_status_check_temp');

    try {
        extractAsar(asarPath, extractDir);
        const updaterPath = path.join(extractDir, 'dist', 'updater.js');
        const code = fs.readFileSync(updaterPath, 'utf8');

        if (code.includes(PATCH_MARKER)) {
            console.log('  Статус: 🔒 Автообновление ОТКЛЮЧЕНО');
        } else {
            console.log('  Статус: 🔓 Автообновление ВКЛЮЧЕНО');
        }

        if (fs.existsSync(backupPath)) {
            console.log('  Бэкап:  ✓ Есть (можно восстановить с --restore)');
        } else {
            console.log('  Бэкап:  ✗ Нет');
        }

        const cacheDir = getUpdateCacheDir();
        if (fs.existsSync(cacheDir)) {
            console.log('  Кэш:   ⚠ Есть скачанные обновления');
        } else {
            console.log('  Кэш:   ✓ Чист');
        }
    } catch (e) {
        console.error('✗ Ошибка проверки:', e.message);
    } finally {
        if (fs.existsSync(extractDir)) {
            fs.rmSync(extractDir, { recursive: true, force: true });
        }
    }
    console.log('');
}

// ============================================================================
// Точка входа
// ============================================================================

if (process.argv.includes('--restore')) {
    restoreUpdate();
} else if (process.argv.includes('--status')) {
    checkStatus();
} else {
    disableUpdate();
}
