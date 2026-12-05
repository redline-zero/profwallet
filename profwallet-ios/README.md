# ProfWallet для iPhone (.ipa без Mac)

Кошелёк на JavaScript + Capacitor. Файл `.ipa` собирает бесплатный облачный Mac на GitHub Actions,
а на iPhone вы устанавливаете его программой Sideloadly с обычным Apple ID.

## 1. Залить на GitHub
1. Зарегистрируйтесь на github.com и создайте **новый пустой репозиторий** (Public, чтобы сборка была бесплатной).
2. Установите **GitHub Desktop** (desktop.github.com), войдите, выберите *File → Add local repository*
   и укажите распакованную папку `profwallet-ios`. (Скрытая папка `.github` должна быть внутри; браузерная загрузка
   её часто теряет, поэтому лучше GitHub Desktop или git.)
3. Нажмите *Commit to main*, затем *Publish repository*.

Через git:
```
cd profwallet-ios
git init && git add -A && git commit -m "ProfWallet" && git branch -M main
git remote add origin https://github.com/ВАШ_ЛОГИН/ВАШ_РЕПОЗИТОРИЙ.git
git push -u origin main
```

## 2. Собрать .ipa
1. В репозитории откройте вкладку **Actions** → *Build iOS IPA* → **Run workflow**.
2. Через 10–15 минут откройте завершённый запуск и скачайте артефакт **ProfWallet-ipa** (внутри `ProfWallet.ipa`).
3. Если сборка красная, откройте её лог, скопируйте последние строки с ошибкой и пришлите мне.

## 3. Установить на iPhone (Windows)
1. Установите iTunes и iCloud с сайта Apple (не из Microsoft Store), затем **Sideloadly** (sideloadly.io).
2. Подключите iPhone кабелем, нажмите «Доверять».
3. Перетащите `ProfWallet.ipa` в Sideloadly, введите Apple ID, нажмите **Start**.
4. На iPhone: *Настройки → Основные → VPN и управление устройством* → доверять вашему Apple ID.
   На iOS 16+ включите *Настройки → Конфиденциальность и безопасность → Режим разработчика*.
5. С бесплатным Apple ID приложение работает **7 дней**, потом его нужно переустановить тем же способом
   (данные сейфа при переустановке поверх сохраняются, но сид-фраза на бумаге обязательна).

## 4. Подключить узел Limbo с компьютера
1. Компьютер и iPhone в одной Wi-Fi сети.
2. Запустите узел так (PowerShell): `$env:LIMBO_HOST="0.0.0.0"; python limbo_node.py`
3. Разрешите Python в брандмауэре Windows для частной сети. Узнайте IPv4 компьютера командой `ipconfig`.
4. В приложении: вкладка **Ещё → Узел Limbo** → `http://IPv4:8545`.

## Что в проекте
- `src/api.js`: ключи (BIP-39/32, SLIP-0010), сейф (PBKDF2 + AES-256-GCM), балансы, отправка BTC/ETH/BNB/TRX/SOL/TON/NOT/LBC.
- `src/ui.js`, `src/style.css`, `src/index.html`: интерфейс (тот же дизайн, нижняя панель под iPhone).
- `.github/workflows/ios.yml`: облачная сборка `.ipa`.

Сейф с компьютера (`wallet_session.enc`) не переносится: на телефоне импортируйте кошелёк по сид-фразе.
Автоблокировка: приложение запрашивает пароль, если было в фоне больше минуты.
