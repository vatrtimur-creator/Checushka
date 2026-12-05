import { DATA_META } from './data.js';
import { readSettings, SETTINGS_KEY, DEFAULT_API, DEFAULT_BATTLEMETRICS_API, validateApiUrl } from './storage.js';
const words = {
  checker:['Чекер','Checker'], raider:['Рейд','Raid'], recycler:['Переработка','Recycling'], decay:['Гнилушки','Decay timers'], raid:['Рейд','Raid'], recycle:['Переработка','Recycling'],
  checkerTitle:['Проверка игрока','Player identification'], raiderTitle:['Калькулятор рейда','Raid calculator'], recyclerTitle:['Калькулятор переработки','Recycling calculator'], decayTitle:['Таймер гнилушек','Decay timers'], decayIntro:['Добавьте предмет или объект и укажите, через сколько он должен исчезнуть. Таймеры хранятся только в этом браузере.','Add an item or object and set when it should disappear. Timers stay in this browser.'],
  checkerIntro:['SteamID из профиля или скриншота. BattleMetrics подключается только через ваш защищённый Worker.','Identify SteamIDs from profiles or screenshots. BattleMetrics is connected only through your protected Worker.'],
  raiderIntro:['Расход взрывчатки по типу цели. Сравнение по сере, а не по числу зарядов.','Compare explosive requirements for a target, ranked by sulfur rather than charge count.'],
  recyclerIntro:['Добавьте предметы в расчёт и выберите переработчик. Выход ресурсов суммируется.','Add items and select a recycler. Resource yields are aggregated across your inventory.'],
  manualTitle:['SteamID64','SteamID64'], manual:['Ручной ввод','Manual input'], idLabel:['Идентификатор или ссылка на профиль','ID or profile URL'], idHelp:['17 цифр или steamcommunity.com/profiles/…','17 digits or steamcommunity.com/profiles/…'], check:['Проверить ID','Check ID'],
  ocrTitle:['Из скриншота','From screenshot'], dropLabel:['Выберите или перетащите скриншот','Choose or drop a screenshot'], noFile:['Файл не выбран','No file selected'], recognize:['Распознать ID','Recognize ID'], cancel:['Отменить','Cancel'], previewAlt:['Выбранный скриншот','Selected screenshot'], ocrPrivacy:['Обработка в браузере. Скриншот не покидает устройство.','Processed in your browser. The screenshot stays on your device.'],
  tracker:['Локальный трекер','Local tracker'], trackerHelp:['Список и заметки хранятся в этом браузере. Steam не подключён по умолчанию.','Players and notes are stored in this browser. Steam is not connected by default.'], add:['Добавить','Add player'], all:['Все','All'], online:['Онлайн','Online'], offline:['Оффлайн','Offline'], unknown:['Неизвестно','Unknown'], statusFilter:['Фильтр статуса','Status filter'], export:['Экспорт JSON','Export JSON'], import:['Импорт','Import'], steamBans:['Steam-блокировки','Steam bans'], noSteamBans:['Не обнаружены','None detected'], steamBansFound:['Обнаружены','Detected'], bansNotChecked:['Не проверено','Not checked'], serverBanCaveat:['Проверка Steam не показывает бан на конкретном Rust-сервере.','Steam checks do not show bans on a specific Rust server.'],
  target:['Цель','Target'], structure:['Сооружение','Structure'], material:['Материал','Material'], quantity:['Количество','Quantity'], totalHp:['Суммарное здоровье','Total health'], allExplosives:['Все типы взрывчатки','Show all explosives'],
  raidMethod:['Твёрдая сторона, прямые попадания, полное здоровье. Округление отдельно для каждой цели.','Hard side, direct hits, full health. Requirements are rounded for each target separately.'], raidOptions:['Варианты расхода','Explosive requirements'], sortSulfur:['По расходу серы','Sorted by sulfur'], raidCaveat:['Чистые варианты: без комбинирования и урона по соседним целям. Модифицированные серверы могут отличаться.','Single explosive options, without mixed attacks or splash damage to adjacent targets. Modded servers may differ.'],
  inventory:['Предметы','Inventory'], searchItems:['Поиск по каталогу','Search catalog'], searchPlaceholder:['AK, rifle, metal…','AK, rifle, metal…'], item:['Предмет','Item'], recyclerType:['Переработчик','Recycler'], basketAdd:['В расчёт','Add to calculation'], resources:['Выход ресурсов','Resource output'], expected:['Ожидаемый','Expected'], resource:['Ресурс','Resource'], amount:['Количество','Amount'], estimatedTime:['Расчётное время','Estimated time'], recycleCaveat:['Полная прочность, базовая эффективность. Дробный выход — математическое ожидание: результат в игре может отличаться.','Full durability, base efficiency. Fractional yields are expected values; actual in-game results may vary.'], copyResult:['Скопировать расчёт','Copy calculation'], newTimer:['Новый таймер','New timer'], localOnly:['Локально','Local'], timerName:['Название','Name'], timerHours:['Часы','Hours'], timerMinutes:['Минуты','Minutes'], addTimer:['Запустить таймер','Start timer'], activeTimers:['Активные таймеры','Active timers'], noTimers:['Таймеров нет','No timers'], noTimersHelp:['Добавьте таймер исчезновения для предмета или объекта.','Add a disappearance timer for an item or object.'], expired:['Истёк','Expired'], addFifteen:['+15 минут','+15 min'], removeTimer:['Удалить','Remove'], timerAdded:['Таймер запущен','Timer started'], invalidTimer:['Укажите название и время не меньше одной минуты.','Enter a name and a duration of at least one minute.'], timerHourShort:['ч','h'], localTimerNote:['Данные таймеров не отправляются на сервер.','Timer data is not sent to a server.'], decayCaveat:['Это ручной таймер. Реальное время исчезновения зависит от предмета, сервера и его настроек.','This is a manual timer. Actual disappearance time depends on the item, server and its settings.'],
  theme:['Тема','Theme'], dark:['Тёмная','Dark'], light:['Светлая','Light'], fontSize:['Размер текста','Text size'], small:['Мелкий','Small'], medium:['Обычный','Medium'], large:['Крупный','Large'], language:['Язык','Language'], apiSettings:['BattleMetrics proxy','BattleMetrics proxy'], apiHint:['Укажите HTTPS Worker с BattleMetrics token на сервере. Token не хранится в браузере.','Enter an HTTPS Worker with the BattleMetrics token stored server-side. The token never enters the browser.'], apiUrl:['Адрес Worker','Worker URL'], apiPrivacy:['SteamID отправляется только на настроенные Worker-адреса.','The SteamID is sent only to the configured Worker URLs.'], battlemetricsApiUrl:['BattleMetrics Worker URL','BattleMetrics Worker URL'], steamLink:['Профиль Steam','Steam profile'], battlemetricsLink:['Профиль BattleMetrics','BattleMetrics profile'], battlemetricsSearch:['Поиск BattleMetrics','BattleMetrics search'], battlemetricsSource:['BattleMetrics','BattleMetrics'], steamSource:['Источник Steam','Steam source'], sourceConfirmed:['Подтверждено','Confirmed'], sourceUnavailable:['Источник недоступен','Source unavailable'], sourceNotConfigured:['Не настроено','Not configured'], steamHoursUnavailable:['Часы Steam не получены','Steam hours unavailable'],
  skip:['К содержимому','Skip to content'], navigation:['Навигация','Navigation'], collapse:['Свернуть','Collapse'], expand:['Развернуть','Expand'], localMode:['Локальный режим','Local mode'], settings:['Настройки','Settings'], dataSource:['Источник игровых данных','Game data source'], storageLabel:['Хранение','Storage'], storageHint:['Данные привязаны к браузеру и адресу сайта. Экспортируйте список перед очисткой хранилища.','Data belongs to this browser and site origin. Export your list before clearing storage.'], dataSnapshot:['Снимок данных','Data snapshot'], affiliation:['Независимый проект. Не связан с Facepunch Studios или Valve.','Independent project. Not affiliated with Facepunch Studios or Valve.'],
  storageMemory:['Изменения только в памяти этой вкладки и исчезнут после перезагрузки. Экспортируйте список JSON сейчас.','Changes exist only in this tab’s memory and will be lost on reload. Export the JSON list now.'],
  storageError:['Хранилище браузера недоступно или повреждено. Изменения не сохраняются; экспортируйте список.','Browser storage is unavailable or corrupted. Changes are not saved; export your list.'], invalidApi:['Нужен HTTPS-адрес без пароля, параметров и фрагмента. HTTP допустим только для localhost.','Use an HTTPS URL without credentials, query or fragment. HTTP is allowed only for localhost.'], copied:['Скопировано','Copied'], copyFail:['Буфер обмена недоступен. Скопируйте текст из открывшегося поля.','Clipboard unavailable. Copy the text from the opened field.'], invalidId:['Введите корректный SteamID64 индивидуального аккаунта или ссылку /profiles/. Короткие ссылки /id/ здесь не поддерживаются.','Enter an individual account SteamID64 or /profiles/ URL. Custom /id/ URLs are not supported here.'], added:['Игрок добавлен','Player added'], duplicate:['Этот игрок уже в списке','This player is already tracked'], deleted:['Игрок удалён','Player removed'], remove:['Удалить','Remove'], note:['Заметка','Note'], saveNote:['Сохранить заметку','Save note'], saved:['Заметка сохранена','Note saved'], refresh:['Обновить','Refresh'], profile:['Профиль Steam','Steam profile'], inventoryLink:['Инвентарь','Inventory'], copyId:['Копировать ID','Copy ID'], addTracked:['В трекер','Track player'], identified:['Идентификатор проверен','ID format verified'], notVerified:['Личность не подтверждена','Identity not verified'], noApi:['Steam API не подключён. Ник, аватар, часы, возраст и онлайн-статус не получены. Проверена только структура идентификатора.','Steam API is not connected. Name, avatar, hours, age and online status are unavailable. Only the ID structure was checked.'], hours:['Часы в Rust','Rust hours'], accountAge:['Возраст аккаунта','Account age'], status:['Статус','Status'], years:['лет','years'], noneTracked:['Список пуст','No tracked players'], emptyTracker:['Добавьте SteamID, чтобы сохранить заметку по игроку.','Add a SteamID to keep a player note.'], emptyFilter:['Нет игроков с таким статусом.','No players match this status.'], importSuccess:['Импортировано: {n}. Дубликаты пропущены.','Imported: {n}. Duplicates skipped.'], invalidImport:['Неверный JSON. Нужен экспорт Rust Util с корректными уникальными SteamID (до 1000 игроков, до 16 МБ).','Invalid JSON. Use a Rust Util export with valid unique SteamIDs (up to 1,000 players, 16 MB).'], exportName:['rust-util-tracker.json','rust-util-tracker.json'], limitPlayers:['Максимум 1000 игроков в локальном списке.','Local list limit: 1,000 players.'],
  invalidFile:['Выберите настоящий PNG/JPG размером до 16 МБ.','Choose a valid PNG/JPG up to 16 MB.'], largeImage:['Размер изображения слишком большой для OCR (не более 20 млн пикселей). Обрежьте область с ID.','Image is too large for OCR (20 million pixels maximum). Crop the SteamID area.'], ocrLoading:['Загрузка локального OCR','Loading local OCR'], ocrRunning:['Распознавание','Recognizing'], ocrNoId:['SteamID не найден. Обрежьте скриншот ближе к ID или введите его вручную.','No SteamID found. Crop closer to the ID or enter it manually.'], ocrFailed:['OCR не завершён. Попробуйте меньший скриншот или введите ID вручную.','OCR could not finish. Try a smaller screenshot or enter the ID manually.'], chooseId:['Найдено несколько ID. Выберите нужный:','Multiple IDs found. Select one:'], checking:['Проверка…','Checking…'], apiFailed:['BattleMetrics Worker не ответил корректно. Подтверждённые данные не получены.','The BattleMetrics Worker did not respond correctly. No confirmed data received.'], apiNotConfigured:['Укажите адрес BattleMetrics Worker в настройках.','Configure the BattleMetrics Worker URL in Settings.'], checkedAt:['Проверено: {time}','Checked: {time}'], not_configured:['Источник не настроен: добавьте token в Worker.','Source is not configured: add the token to the Worker.'], forbidden:['BattleMetrics запретил доступ для этого token или аккаунта.','BattleMetrics denied access for this token or account.'], not_found:['Игрок не найден в доступных данных BattleMetrics.','Player was not found in the available BattleMetrics data.'], rate_limited:['BattleMetrics временно ограничил запросы.','BattleMetrics rate-limited the request.'], source_unavailable:['BattleMetrics временно недоступен.','BattleMetrics is temporarily unavailable.'], invalid_identifier:['Некорректный идентификатор.','Invalid identifier.'],
  wood:['Дерево','Wood'], stone:['Камень','Stone'], metal:['Металл','Metal'], armored:['Бронированный','Armored'], sheet:['Листовой металл','Sheet metal'], wall:['Стена','Wall'], floor:['Перекрытие','Floor'], door:['Дверь','Door'], garage:['Гаражная дверь','Garage door'], external_wall:['Высокая внешняя стена','High external wall'], high_wall:['Высокая внешняя стена','High external wall'], sheet_door:['Металлическая дверь','Sheet metal door'], external:['Высокая внешняя стена','High external wall'],
  perTarget:['{hp} HP / цель × {qty}','{hp} HP / target × {qty}'], invalidQuantity:['Количество должно быть целым числом от 1 до 999.','Quantity must be an integer from 1 to 999.'], bestSulfur:['Мин. сера','Least sulfur'], sulfur:['Сера','Sulfur'], gunpowder:['Порох','Gunpowder'], damageEach:['Урон / ед.','Damage / unit'], components:['Компоненты крафта','Crafting components'], perTargetCount:['{n} / цель','{n} / target'], pieces:['шт.','units'], noItems:['Предметы не найдены','No matching items'], catalogCount:['{n} предметов','{n} items'], emptyBasket:['Добавьте предметы в расчёт.','Add items to the calculation.'], efficiency:['Эффективность {n}% · базовое время {s} сек','Efficiency {n}% · base interval {s} sec'], seconds:['сек','sec'], cycleTime:['Время — последовательная оценка по предметам, без параллельных слотов, очереди и перемещения.','Time is a sequential per-item estimate, excluding parallel slots, queues and inventory transfers.']
};
export let settings = {theme:'dark',font:'medium',language:'ru',collapsed:false,api:DEFAULT_API,battlemetricsApi:DEFAULT_BATTLEMETRICS_API};
let flashTimer;
export function t(key, values = {}) {
  let result = words[key]?.[settings.language === 'en' ? 1 : 0] || key;
  for (const [name, value] of Object.entries(values)) result = result.replaceAll(`{${name}}`, String(value));
  return result;
}
export function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) {
    if (key === 'text') node.textContent = value;
    else if (key === 'class') node.className = value;
    else node.setAttribute(key, String(value));
  }
  for (const child of children) node.append(child);
  return node;
}
export function showStorageError() {
  const notice = document.getElementById('storage-error');
  notice.textContent = t('storageError'); notice.hidden = false;
}
export function flash(message) {
  const node = document.getElementById('flash');
  node.textContent = message; node.hidden = false;
  clearTimeout(flashTimer); flashTimer = setTimeout(() => { node.hidden = true; }, 4500);
}
export function fmt(value, digits = 2) {
  return new Intl.NumberFormat(settings.language === 'ru' ? 'ru-RU' : 'en-US', {maximumFractionDigits:digits}).format(value);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); flash(t('copied')); }
  catch { window.prompt(t('copyFail'), text); }
}
export function setError(id, message) {
  const node = document.getElementById(id); node.textContent = message || ''; node.hidden = !message;
}
function apply() {
  document.documentElement.lang = settings.language;
  document.documentElement.dataset.theme = settings.theme;
  document.documentElement.dataset.font = settings.font;
  document.body.classList.toggle('sidebar-collapsed', settings.collapsed);
  document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(node.dataset.i18n); });
  for (const attr of ['title', 'placeholder', 'alt', 'aria']) {
    document.querySelectorAll(`[data-i18n-${attr}]`).forEach(node => node.setAttribute(attr === 'aria' ? 'aria-label' : attr, t(node.getAttribute(`data-i18n-${attr}`))));
  }
  document.querySelectorAll('[data-setting]').forEach(node => { node.value = settings[node.dataset.setting]; });
  const collapse = document.getElementById('collapse-sidebar');
  collapse.setAttribute('aria-expanded', String(!settings.collapsed));
  collapse.setAttribute('aria-label', t(settings.collapsed ? 'expand' : 'collapse'));
  collapse.title = t(settings.collapsed ? 'expand' : 'collapse');
  document.getElementById('collapse-glyph').textContent = settings.collapsed ? '[ → ]' : '[ ← ]';
  document.title = `${t(`${document.body.dataset.page}Title`)} — Rust Util`;
  document.dispatchEvent(new Event('settingschange'));
}
function persist() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
  catch { showStorageError(); }
}
export function init() {
  try { settings = readSettings(localStorage); }
  catch { showStorageError(); }
  if (validateApiUrl(settings.api) === null) settings.api = DEFAULT_API;
  if (validateApiUrl(settings.battlemetricsApi) === null) settings.battlemetricsApi = DEFAULT_BATTLEMETRICS_API;
  document.querySelectorAll('[data-setting]').forEach(node => node.addEventListener('change', () => {
    const key = node.dataset.setting;
    const value = key === 'api' || key === 'battlemetricsApi' ? validateApiUrl(node.value) : node.value;
    if (value === null) { flash(t('invalidApi')); node.value = settings.api; return; }
    settings[key] = value;
    persist(); apply();
  }));
  document.getElementById('collapse-sidebar').addEventListener('click', () => { settings.collapsed = !settings.collapsed; persist(); apply(); });
  const version = DATA_META.buildId || DATA_META.build || DATA_META.version || DATA_META.commit?.slice(0, 7) || 'snapshot';
  document.getElementById('data-version').textContent = String(version);
  apply();
}
export async function fetchPlayer(steamid) {
  if (!settings.api && !settings.battlemetricsApi) throw new Error('apiNotConfigured');
  const request = async base => { const response=await fetch(`${base}/players/${steamid}`,{signal:AbortSignal.timeout(12000),credentials:'omit',cache:'no-store',headers:{Accept:'application/json'}}); const data=await response.json().catch(()=>null); if(!response.ok) throw new Error(data?.status&&words[data.status]?data.status:'apiFailed'); return data; };
  const data=settings.api ? await request(settings.api) : {steamid,status:'unknown',nickname:'',avatar_url:'',steam_hours:null,timecreated:null,bans:{checked:false}};
  if(!data||data.steamid!==steamid||!['online','offline','unknown'].includes(data.status)) throw new Error('apiFailed');
  let avatar=''; try { const url=new URL(data.avatar_url); if(url.protocol==='https:') avatar=url.href; } catch {}
  const rawBans=data.bans&&typeof data.bans==='object'?data.bans:null;
  const bans=rawBans&&rawBans.checked===true?{checked:true,banned:rawBans.banned===true,vac_banned:rawBans.vac_banned===true,game_banned:rawBans.game_banned===true,community_banned:rawBans.community_banned===true,economy_banned:rawBans.economy_banned===true,vac_bans:Number.isInteger(rawBans.vac_bans)?rawBans.vac_bans:0,game_bans:Number.isInteger(rawBans.game_bans)?rawBans.game_bans:0,days_since_last_ban:Number.isInteger(rawBans.days_since_last_ban)?rawBans.days_since_last_ban:null}:{checked:false,banned:null,vac_banned:null,game_banned:null,community_banned:null,economy_banned:null,vac_bans:null,game_bans:null,days_since_last_ban:null};
  const result={steamid,nickname:typeof data.nickname==='string'?data.nickname.slice(0,128):'',avatar_url:avatar,status:data.status,steam_hours:Number.isFinite(data.steam_hours)&&data.steam_hours>=0?data.steam_hours:null,timecreated:Number.isFinite(data.timecreated)&&data.timecreated>0&&data.timecreated*1000<=Date.now()?data.timecreated:null,bans,steam_source:settings.api?'confirmed':'not_configured',battlemetrics:{status:'not_configured',profile_url:'',search_url:`https://www.battlemetrics.com/players?filter[search]=${encodeURIComponent(steamid)}`},checkedAt:Date.now()};
  if(settings.battlemetricsApi){ try { const bm=await request(settings.battlemetricsApi); result.battlemetrics=bm.battlemetrics||result.battlemetrics; } catch(error) { result.battlemetrics={status:['forbidden','not_found','rate_limited','source_unavailable','not_configured'].includes(error.message)?error.message:'source_unavailable',profile_url:'',search_url:result.battlemetrics.search_url}; } }
  return result;
}
