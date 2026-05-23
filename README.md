# Antigravity Disable Update 🔒

> Блокировка автообновления [Antigravity IDE](https://antigravity.dev) для пользователей сторонних шлюзов авторизации.

![Платформа](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-blue)
![Лицензия](https://img.shields.io/badge/license-MIT-brightgreen)

## ⚠️ Проблема

При обновлении Antigravity до новой версии шлюзы авторизации (например, `gate.antig.ru`) перестают работать.
Новый `language_server.exe` отправляет токен в изменённом формате, и сервер возвращает:

```
failed to fetch user info: 401 Unauthorized
```

Вы теряете доступ к IDE и вынуждены откатываться на старую версию через переустановку.

## ✨ Решение

Скрипт `disable_update.js` полностью блокирует автообновление Antigravity:

- Отключает автоматическое скачивание обновлений
- Убирает кнопку **«Restart to Update»**
- Удаляет уже скачанные обновления из кэша
- Создаёт резервную копию для отката

## 🚀 Установка и использование

### Требования
- [Node.js](https://nodejs.org/) 16+
- Установленный Antigravity IDE

### Отключить автообновление
```bash
git clone https://github.com/mdn77/antigravity-disable-update.git
cd antigravity-disable-update
node disable_update.js
```
После выполнения **перезапустите Antigravity**.

### Проверить статус
```bash
node disable_update.js --status
```

### Восстановить автообновление
```bash
node disable_update.js --restore
```

## 🔧 Что делает скрипт

| Шаг | Действие |
|-----|----------|
| 1 | Находит папку установки Antigravity автоматически |
| 2 | Создаёт резервную копию `app.asar` → `app.asar.update-backup` |
| 3 | Патчит `updater.js` — отключает `autoDownload`, блокирует `checkForUpdates()` и `quitAndInstall()` |
| 4 | Пересобирает `app.asar` и удаляет кэш обновлений |

## 🛡️ Безопасность

- Скрипт **не меняет** бинарные файлы (`Antigravity.exe`, `language_server.exe`)
- Перед патчингом всегда создаётся **бэкап** `app.asar`
- Восстановление одной командой: `node disable_update.js --restore`
- Повторный запуск безопасен (определяет, что патч уже применён)

## 📋 Лицензия

[MIT](LICENSE)
