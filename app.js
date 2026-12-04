import { createCart } from './cart.js?v=mobile-booking-order-preview';
import { installLodgingInfo } from './lodging-info.js?v=mobile-sheet';
import { assets } from './asset-map.js?v=sticky-modal-header';
import { PAYMENT_INFO } from './payment-info.js';
import { FINANCE_DEFAULTS, FINANCE_METHODS, FINANCE_INFO, financeIcon, financeDetails } from './financing.js?v=mobile-payment';
import { STEPS, ROUTES, FLIGHTS, PRESETS, VEHICLES, CHEAPEST_VEHICLE_INDEX, DEFAULT_TRANSFER_COST, WISHES, COUNTRIES, DEMO_PROMO, priceCheckSeconds, transferSelected, transferCost, sameDocument, presetOwner, freshState, selectedFlight, cardTotal, totals, matchingFlights, bookingErrors, BAGGAGE_PRICE, baggageOptions, baggageAllowances, baggageAdditions, arrivesNextDay, returnStopover, STOPOVER_AIRPORT, flightLegType } from './model.js?v=cart-order-payment';

const KEY = 'level-travel-cart-base-checkout-v1';
let state = freshState();
try {
  if (new URLSearchParams(location.search).has('reset')) sessionStorage.removeItem(KEY);
  const saved = JSON.parse(sessionStorage.getItem(KEY));
  if (saved?.version === 1 && saved.buyer && saved.tourists?.length === 2 && saved.services && saved.flightExtras) {
    state = { ...saved, flightExtras: { ...state.flightExtras, ...saved.flightExtras } };
  }
} catch { /* A clean session remains usable if browser storage is unavailable. */ }
state.services = { ...freshState().services, ...state.services };
state.filters = { ...freshState().filters, ...state.filters };
if (typeof state.filters.operator === 'boolean') {
  state.filters.operator = state.filters.operator ? ['Level.Travel'] : [];
}
const ui = { step: 0, modal: null, sections: { ...state.summarySections }, banner: true, pointsDraft: String(state.pointsDraft ?? (state.points || '')), paymentMethod: state.paymentMethod || 'sbp', card: { number: '', expiry: '', code: '' }, invalid: new Set() };
ui.rewardsTab = state.rewardsTab === 'promo' ? 'promo' : 'points';
ui.promoDraft = state.promoDraft || '';
ui.rewardsErrors = { points: '', promo: '' };
ui.afterPaymentOpen = false;
ui.openFilters = state.openFilters || {};
ui.paymentTab = state.paymentTab==='installments'?'installments':'now';
state.finance = {...FINANCE_DEFAULTS,...state.finance};
let modalTrigger = null;
ui.countryMenu = null;
ui.jointCountOpen = false;
const JOINT_COUNTS = [2, 3, 4];
ui.transferExpanded = { toHotel: false, toAirport: false };
ui.errors = {};
const FIELD_ERRORS = {
  required: 'Обязательное поле',
  email: 'Похоже, почта написана неверно',
  phone: 'Похоже, телефон написан неверно',
  date: 'Похоже, дата написана неверно',
  duplicate: 'Этот документ уже указан у 1-го туриста',
};
let countryTypeahead = '';
let countryTypedAt = 0;
const app = document.querySelector('#app');
const mobileViewport = matchMedia('(max-width: 767px)');
const flightLoadingOperators = ['Level.Travel', 'Anex', 'Библио-Глобус'];
const flightLoadingOperatorMs = 1300;
const flightLoadingFiltersMs = 2800;
const flightLoadingResultsMs = flightLoadingOperators.length * flightLoadingOperatorMs;
let flightLoadingStartedAt = null;
const mobileFlights = () => ui.step === 0 && !ui.success && mobileViewport.matches;
const mobileBooking = () => mobileViewport.matches && (cart.isPage() ? cart.isBooking() : ui.step === 1);
const mobileServices = () => mobileViewport.matches && (cart.isPage() ? cart.isServices() : ui.step === 2);
const mobilePayment = () => mobileViewport.matches && (cart.isPage() ? cart.isPayment() || cart.isSuccess() : ui.step === 3);
const mobileOrderStep = () => mobileBooking() || mobileServices() || mobilePayment();
const activeFilters = () => ui.mobileFilters?.draft ?? state.filters;
const mobileIcon = (asset, cls = '', alt = '') => `<img src="./assets/mobile/${asset}.svg" class="${cls}" alt="${alt}">`;
const formatNumber = value => new Intl.NumberFormat('ru-RU').format(value);
const money = value => formatNumber(value) + ' ₽';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function img(context, name, cls = '', alt = '', extra = '') {
  const src = assets[context]?.[name];
  if (!src) throw new Error(`Missing Figma asset: ${context}/${name}`);
  return `<img src="${src}" class="${cls}" alt="${esc(alt)}" ${extra}>`;
}
const icon = (name, cls = '') => img('booking-summary', name, `icon ${cls}`);
const quotedTransfer = f => f.id===state.selected&&transferSelected(state.services) ? totals(state).additions.filter(([label])=>label.startsWith('Индивидуальный трансфер')).reduce((sum,[,price])=>sum+price,0) : DEFAULT_TRANSFER_COST;
const baggageText = weight => weight ? 'Багаж ' + weight + ' кг' : 'Багажа нет';
const quote = f => cardTotal(f,state.flightExtras[f.id],f.id===state.selected?state.services:undefined);
const chevron = (open = false) => img('booking-summary', 'imgChevron', `chevron ${open ? 'up' : ''}`);
const pending = name => `data-pending="${esc(name)}"`;
const switchButton = (checked, action, label, props = '') => `<button type="button" class="switch ${checked ? 'is-on' : ''}" role="switch" aria-checked="${checked}" aria-label="${esc(label)}" data-action="${action}" data-focus="${action}-${esc(label)}" ${props}><span></span></button>`;
function save() { try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* Storage is optional. */ } }
function checkedStep(step) {
  if (step > 1) {
    const errors = bookingErrors(state);
    if (Object.keys(errors).length) {
      ui.errors = errors; ui.invalid = new Set(Object.keys(errors));
      return 1;
    }
  }
  return step;
}
function routeFromUrl() {
  cart.readRoute();
  const params = new URLSearchParams(location.search);
  ui.success=false;
  if(params.get('step')==='success'&&state.paymentResult&&state.selected){ui.step=3;ui.success=true;return;}
  const route = ROUTES.indexOf(params.get('step'));
  ui.step = Math.min(Math.max(0, route), state.visited);
  if (ui.step > 0 && !state.selected) ui.step = 0;
  const target = checkedStep(ui.step);
  if (target !== ui.step) {
    ui.step = target;
    const url = new URL(location.href); url.search = '?step=' + ROUTES[target];
    history.replaceState({ step: target }, '', url);
  }
}
function navigate(step, replace = false) {
  ui.success=false;
  ui.modal = null;
  ui.mobileFilters = null;
  ui.countryMenu = null;
  ui.jointCountOpen = false;
  const requested = Math.max(0, Math.min(step, state.visited));
  ui.step = checkedStep(requested);
  const url = new URL(location.href);
  url.search = ui.step ? '?step=' + ROUTES[ui.step] : '';
  history[replace ? 'replaceState' : 'pushState']({ step: ui.step }, '', url);
  cart.readRoute();
  render();
  window.scrollTo(0, 0);
  if (ui.step !== requested) document.querySelector('input[aria-invalid="true"],.gender-field.invalid input')?.focus();
  else document.querySelector('main h1')?.focus({ preventScroll: true });
}
const cartStepLabels = [STEPS[0], 'Корзина', ...STEPS.slice(1)];
const stepDivider = '<span class="step-divider" aria-hidden="true">/</span>';
function stepButton(label, index, current, action, disabled) {
  const active = index === current;
  const done = index < current;
  return `<button type="button" class="step ${active ? 'active' : done ? 'done' : ''}" ${action} ${active ? 'aria-current="step"' : ''} ${disabled ? 'disabled' : ''}>${done ? img('steps-completed','imgCheckMark','done-mark') : ''}${label}</button>`;
}
function steps(current = ui.step) {
  const buttons = STEPS.map((label, index) => stepButton(label, index, current, `data-action="step" data-step="${index}"`, index > state.visited || index === current));
  const items = mobileOrderStep() ? `${buttons[0]}${stepDivider}<div class="mobile-remaining-steps">${buttons.slice(1).join(stepDivider)}</div>` : buttons.join(stepDivider);
  return `<nav class="steps" aria-label="Этапы бронирования">${items}</nav>`;
}
function basketSteps(current, { emptyBasket = false } = {}) {
  const actions = ['data-cart-action="flights"', 'data-cart-action="basket"', 'data-cart-action="travellers"', 'data-cart-action="services"'];
  const labels = emptyBasket ? cartStepLabels.slice(0, 2) : cartStepLabels;
  const items = labels.map((label, index) => stepButton(label, index, current, actions[index] ?? '', index >= current)).join(stepDivider);
  return `<nav class="steps cart-steps" aria-label="Этапы бронирования">${items}</nav>`;
}
function headerIcon(name, alt = '') {
  return `<img src="./assets/cart-header/${name}.svg" alt="${alt}">`;
}
function desktopCartHeader() {
  const items = [
    ['profile', 'Профиль', '876'],
    ['messages', 'Сообщения', '3'],
    ['services', 'Сервисы'],
    ['help', 'Помощь'],
    ['orders', 'Заказы'],
    ['favorites', 'Избранное', '3'],
  ];
  return `<header class="site-header flight-header cart-desktop-header" data-node-id="16866:13750">
    ${headerIcon('logo', 'Level.Travel')}
    <div class="cart-header-search">
      <span class="cart-header-search-type">Туры${headerIcon('chevron')}</span>
      <span>Анталья</span><span>13 ноя – 20 ноя</span><span class="cart-header-search-party">2 чел.</span>
      ${headerIcon('search')}
    </div>
    <div class="header-items">
      ${items.map(([name, label, badge]) => `<div class="header-item">
        ${headerIcon(name)}<span>${label}</span>
        ${badge ? `<small class="list-count${name === 'profile' ? ' cart-profile-count' : ''}">${badge}</small>` : ''}
      </div>`).join('')}
      ${cart.headerButton(headerIcon)}
    </div>
  </header>`;
}
function header() {
  const cartCheckout = cart.isBooking() || cart.isServices() || cart.isPayment() || cart.isSuccess();
  if (mobileFlights() || mobileOrderStep() || (cart.isPage() && mobileViewport.matches)) return `<header class="site-header mobile-flight-header">${mobileIcon('logo','mobile-logo','Level.Travel')}<span>${mobileIcon('messenger')}Помощь 24/7</span>${cartCheckout ? '' : cart.headerButton(headerIcon)}</header>`;
  if (!cartCheckout && (ui.step === 0 || cart.isPage())) return desktopCartHeader();
  return `<header class="site-header" data-node-id="16169:24129">${img('booking-header','imgLogoEngOneLineFull','logo','Level.Travel')}<div class="checkout-header-items">${[['imgMessenger','Помощь 24/7'],['imgSearch','Новый поиск'],['imgProfile','Профиль']].map(([asset,label]) => `<span>${img('booking-header',asset,'icon')}${label}</span>`).join('')}</div></header>`;
}
const defaultFlightFilters = freshState().filters;
function filterChanged(filters, key) {
  return JSON.stringify(filters[key]) !== JSON.stringify(defaultFlightFilters[key]);
}
function resetFilterButton(key, title) {
  return `<button type="button" class="filter-section-reset" data-action="reset-filter-section" data-filter-key="${key}" aria-label="Сбросить фильтр «${title}»" ${filterChanged(activeFilters(), key) ? '' : 'hidden'}>Сбросить</button>`;
}
function flightsForFilter(filters, group, value) {
  const selected = Array.isArray(defaultFlightFilters[group]) ? [value] : value;
  return matchingFlights({ ...state, filters: { ...filters, [group]: selected } });
}
function lowestFlightPrice(flights) {
  return flights.length ? money(Math.min(...flights.map(quote))) : '—';
}
function checkRow(group, value, label, type = 'checkbox', icon = '') {
  const filters = activeFilters();
  const current = filters[group];
  const checked = Array.isArray(current) ? current.includes(value) : current === value;
  if (!checked && !flightsForFilter(defaultFlightFilters, group, value).length) return '';
  const price = lowestFlightPrice(flightsForFilter(filters, group, value));
  return `<label class="filter-choice${icon ? ' airline-filter' : ''}"><input type="${type}" name="filter-${group}" data-filter="${group}" data-focus="filter-${group}-${value}" value="${value}" ${checked ? 'checked' : ''}>${icon}<span>${label}</span><span class="filter-price">${price}</span></label>`;
}
function refreshFilterPrices() {
  const filters = activeFilters();
  for (const button of app.querySelectorAll('.filter-section-reset')) {
    button.hidden = !filterChanged(filters, button.dataset.filterKey);
  }
  for (const input of app.querySelectorAll('.filters input[data-filter], .mobile-filter-sheet input[data-filter]')) {
    const price = input.closest('.filter-choice').querySelector('.filter-price');
    price.textContent = lowestFlightPrice(flightsForFilter(filters, input.dataset.filter, input.value));
  }
  const rangePrice = lowestFlightPrice(matchingFlights({ ...state, filters }));
  for (const price of app.querySelectorAll('.range-caption .filter-price')) price.textContent = rangePrice;
}
const FILTER_TITLES={outTime:'Время вылета туда',backTime:'Время вылета обратно',arrival:'Дата прибытия туда',airlineOut:'Авиакомпания туда',airlineBack:'Авиакомпания обратно',moscow:'Аэропорты Москвы',destination:'Аэропорт Антальи',cabin:'Класс перелета',maxFlight:'Максимальное время полета'};
const clockText = value => String(Math.floor(value/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0');
const plural = (n,one,few,many) => n%100>=11&&n%100<=14?many:n%10===1?one:n%10>=2&&n%10<=4?few:many;
const durationText = value => {const d=Math.floor(value/1440),h=Math.floor(value%1440/60),m=value%60;return `${d?d+' '+plural(d,'день','дня','дней')+' ':''}${h} ${plural(h,'час','часа','часов')} ${m} ${plural(m,'минута','минуты','минут')}`;};
function filterRange(key) {
  const bounds=key==='outTime'?[35,1210]:key==='backTime'?[265,1385]:[0,1730];
  const filters=activeFilters();
  const values=key==='maxFlight'?[bounds[0],filters[key]]:filters[key];
  const text=key==='maxFlight'?durationText(values[1]):values.map(clockText).join(' — ');
  return `<div class="range-caption"><span data-range-caption="${key}">${text}</span><span class="filter-price">${lowestFlightPrice(matchingFlights({ ...state, filters }))}</span></div><div class="filter-range" data-range-track="${key}" style="--start:${(values[0]-bounds[0])/(bounds[1]-bounds[0])*100}%;--end:${(values[1]-bounds[0])/(bounds[1]-bounds[0])*100}%">${(key==='maxFlight'?[1]:[0,1]).map(i=>`<input type="range" class="filter-range-input" data-range="${key}" data-end="${i}" data-focus="range-${key}-${i}" min="${bounds[0]}" max="${bounds[1]}" step="5" value="${values[i]}" aria-label="${FILTER_TITLES[key]}${key==='maxFlight'?'':i?' — до':' — от'}" aria-valuetext="${key==='maxFlight'?durationText(values[i]):clockText(values[i])}">`).join('')}</div>`;
}
function expandedFilters() {
  return Object.entries(FILTER_TITLES).map(([key,title])=>{
    const open=ui.mobileFilters ? ui.mobileFilters.open[key] !== false : !!ui.openFilters[key];let content='';
    if(open){
      if(['outTime','backTime','maxFlight'].includes(key))content=filterRange(key);
      else if(key==='arrival')content=checkRow(key,'13','13 ноя, пт')+checkRow(key,'14','14 ноя, сб');
      else if(key==='moscow')content=checkRow(key,'DME','Домодедово, DME')+checkRow(key,'VKO','Внуково, VKO')+checkRow(key,'SVO','Шереметьево, SVO');
      else if(key==='destination')content=checkRow(key,'AYT','Анталья, AYT');
      else if(key==='cabin')content=checkRow(key,'economy','Экономкласс','radio')+checkRow(key,'business','Бизнес-класс','radio');
      else content = [
        ['S7','S7 Airlines','imgAirlineLogo'], ['Pegasus Airlines','Pegasus Airlines','imgAirlineLogo1'],
        ['Победа','Победа','imgAirlineLogo2'], ['Аэрофлот','Аэрофлот',null],
      ].map(([value,label,asset]) => checkRow(key, value, label, 'checkbox', asset
        ? img('filter-time',asset,'filter-airline-logo')
        : airlineImage(value,'filter-airline-logo'))).join('');
    }
    return `<section class="extra-filter"><div class="filter-section-header"><button type="button" class="filter-heading" data-action="filter-toggle" data-filter-key="${key}" data-focus="filter-heading-${key}" aria-expanded="${open}" aria-controls="filter-content-${key}">${title}${img('filter-time',open?'imgChevron1':'imgChevron','small-chevron')}</button>${resetFilterButton(key,title)}</div><div class="extra-filter-content" id="filter-content-${key}" ${open?'':'hidden'}>${content}</div></section>`;
  }).join('');
}
const QUICK_FILTERS = { baggage: 'С багажом', connections: 'Пересадки' };
function quickFilterRows(key) {
  return key === 'baggage'
    ? checkRow('baggage','all','Все','radio') + checkRow('baggage','included','С багажом','radio') + checkRow('baggage','20kg','С багажом от 20 кг','radio')
    : checkRow('connections','direct','Прямой перелёт') + checkRow('connections','one','1 пересадка');
}
function filters() {
  const group = (key, title, content, extra = '') => `<section class="filter-group"><div class="filter-section-header"><h3>${title}</h3>${resetFilterButton(key,title)}</div>${content}${extra}</section>`;
  const banner = ui.banner ? `<div class="flight-banner"><button type="button" class="banner-body" data-action="flight-info" data-focus="flight-info"><span>Что такое регулярные, чартертные и блочные рейсы?</span>${img('flight-filters','imgPlane','banner-plane')}</button><button type="button" class="banner-close" data-action="dismiss-banner" aria-label="Скрыть подсказку">${img('flight-filters','imgXMark')}</button></div>` : '';
  return `<aside class="filters" aria-label="Фильтры перелётов" data-node-id="15961:64404">
    ${group('confirmation','Скорость подтверждения', checkRow('confirmation','instant','Моментальное подтверждение','radio') + checkRow('confirmation','quick','Быстрое подтверждение','radio') + checkRow('confirmation','all','Все туры','radio'))}
    ${group('operator','Туроператор',checkRow('operator','Level.Travel','Level.Travel') + checkRow('operator','Biblio Globus','Библио Глобус'))}
    ${group('connections','Пересадки',quickFilterRows('connections'))}
    ${group('duration','Длительность пересадок',[['short','до 3 часов'],['medium','от 3 до 6 часов'],['long','от 6 до 12 часов'],['longest','больше 12 часов']].map(v=>checkRow('duration',...v)).join(''))}
    ${group('flightType','Тип рейса',checkRow('flightType','block','Блочный рейс')+checkRow('flightType','regular','Регулярный рейс')+checkRow('flightType','charter','Чартерный рейс'),ui.mobileFilters ? banner : '')}
    ${!ui.mobileFilters && banner ? `${banner}<div class="filter-divider" aria-hidden="true"></div>` : ''}
    ${group('baggage','С багажом',quickFilterRows('baggage'))}
    ${group('transfer','Трансфер',checkRow('transfer','all','Все','radio')+checkRow('transfer','included','Трансфер включен','radio')+checkRow('transfer','paid','Доступен платный трансфер','radio'))}
    ${expandedFilters()}
  </aside>`;
}
const mobileSheetHandle = '<div class="mobile-sheet-handle" aria-hidden="true"></div>';
function mobileFilterDialog() {
  const { kind } = ui.mobileFilters;
  const full = kind === 'all';
  const reset = `<button type="button" class="mobile-filter-reset" data-action="reset-mobile-filters" data-focus="mobile-filter-reset">Сбросить</button>`;
  const title = `<h2 id="mobile-filter-title">${full ? 'Фильтры' : QUICK_FILTERS[kind]}</h2>`;
  const apply = `<button type="button" class="button primary" data-action="apply-mobile-filters" data-focus="apply-mobile-filters" aria-live="polite">${mobileFilterResultLabel()}</button>`;
  return `<dialog class="mobile-dialog ${full ? 'mobile-filters-full' : 'mobile-bottom-sheet mobile-filter-sheet'}" aria-labelledby="mobile-filter-title"><div class="modal-pane">${full ? `<header class="mobile-dialog-header">${reset}${title}${mobileClose('Закрыть фильтры','close-mobile-filters')}</header>${filters()}` : `${mobileSheetHandle}<section class="filter-group"><header class="filter-section-header">${title}${resetFilterButton(kind,QUICK_FILTERS[kind])}</header>${quickFilterRows(kind)}</section>`}<div class="mobile-filter-footer">${apply}</div></div></dialog>`;
}
function mobileFilterResultLabel() {
  const count = matchingFlights({ ...state, filters: ui.mobileFilters.draft }).length;
  return `Показать ${count} ${plural(count,'рейс','рейса','рейсов')}`;
}
function mobileClose(label, action = 'close-modal') {
  return `<button type="button" class="modal-close" data-action="${action}" data-focus="${action}" aria-label="${label}">${img('modal-sticky-header','imgXMark')}</button>`;
}
function lodging(compact = false, focusScope = compact ? 'summary' : 'preview') {
  return `<div class="lodging-details ${compact ? 'compact' : ''}"><button type="button" class="lodging-item" data-lodging-info="hotel" data-focus="hotel-${focusScope}">${img('lodging','imgFrame','hotel-photo','Отель Ozkaymak Falez')}<div><span class="muted">Отель</span><strong>Ozkaymak Falez Hotel · 5 звёзд</strong></div></button><button type="button" class="lodging-item" data-lodging-info="room" data-focus="room-${focusScope}">${img('lodging','imgFrame1','hotel-photo','Стандартный номер')}<div><span class="muted">Номер и питание</span><strong>Стандартный с видом на окрестности · Ультра всё включено</strong></div></button></div>`;
}
function airlineImage(airline, cls = 'airline-logo') {
  if (airline === 'Аэрофлот') return `<img src="./assets/mobile/aeroflot.png" class="${cls}" alt="Аэрофлот">`;
  return airline === 'S7' ? img('flight-card','imgAirlineLogo',cls,'S7 Airlines') : airline === 'Победа' ? img('flight-second','imgAirlineLogo',cls,'Победа') : img('flight-card','imgAirlineLogo1',cls,'Pegasus Airlines');
}
const FLIGHT_TYPE_LABELS = { regular: 'Регулярный', charter: 'Чартерный', block: 'Блочный' };
function flightLeg(f, back, extras) {
  const airline = back ? f.back : f.outbound;
  const hand = back ? f.handBack : f.handOut;
  const baggageWeight = baggageAllowances(f, extras)[Number(back)];
  const shortDate = back ? '20 ноя' : '13 ноя';
  const earlyDeparture=Number((back?f.backTime:f.outTime).split(':')[0])<6;
  const moscow = (back ? f.backAirport : f.outAirport).split(', ').at(-1);
  const connection = back && f.transfer;
  const cities = back ? ['Анталья', 'Москва'] : ['Москва', 'Анталья'];
  const airports = back ? ['AYT', moscow] : [moscow, 'AYT'];
  const duration = back ? f.backDuration : f.outDuration || '5 ч 10 м';
  const note = earlyDeparture ? ' · Ранний вылет' : back && f.lateReturn ? ' · Поздний вылет' : '';
  return `<span class="flight-leg">
    <span class="airline-line">${airlineImage(airline)}<span>
      <span>${back ? 'Обратно' : 'Туда'} ${airline === 'S7' ? 'S7 Airlines' : airline} · ${FLIGHT_TYPE_LABELS[flightLegType(f, back)]} · Эконом</span>
      <span>Ручная кладь${hand ? ' ' + hand : ''} · ${baggageText(baggageWeight)}${note}</span>
    </span></span>
    <span class="flight-card-path">
      <span class="muted">${shortDate}</span>
      <span class="flight-card-route-caption muted" title="${connection ? 'Пересадка ' + connection : 'Прямой'}">${duration} в пути · ${connection ? '1 пересадка' : 'Прямой'}</span>
      <span class="muted">${back && arrivesNextDay(f) ? '21 ноя' : shortDate}</span>
      <strong>${back ? f.backTime : f.outTime}</strong>
      <span class="flight-card-route-line${connection ? ' connecting' : ''}${connection && f.id === 's7-pegasus-longest' ? ' long-connection' : ''}">
        <span>${airports[0]}</span>${connection ? `<span>${STOPOVER_AIRPORT.code}</span>` : ''}<span>${airports[1]}</span>
      </span>
      <strong>${back ? f.backArrival : f.outArrival}</strong>
      <span class="muted">${cities[0]}</span><span class="muted">${cities[1]}</span>
    </span>
  </span>`;
}
function flightCard(f) {
  const e = state.flightExtras[f.id];
  const baggage = baggageOptions(f);
  const baggageLabel = baggage.length === 2 ? 'Багаж туда и обратно' : baggage[0]?.label.replace(' на перелёт', '');
  const baggagePrice = BAGGAGE_PRICE * baggage.length;
  const baggageAdded = baggage.every(({key}) => e[key]);
  const mobile = mobileFlights();
  const inCart = cart.hasFlight(f.id);
  const basketIcon = headerIcon(mobile && inCart ? 'basket-active' : 'basket');
  const iconBooking = !mobile && inCart;
  const privateTransfer = f.includedPrivateTransfer || e.privateTransfer;
  const returnBaggageOnly = baggage.length === 1 && baggage[0].key === 'baggageBack';
  const extras = f.includedPrivateTransfer ? [] : [
    ['Индивидуальный', 'трансфер', quotedTransfer(f), 'flight-transfer', e.privateTransfer],
  ];
  if (baggage.length) {
    const [firstLine, secondLine] = baggage.length === 2 ? ['Багаж туда и', 'обратно'] : [baggageLabel, ''];
    extras.push([firstLine, secondLine, baggagePrice, 'flight-baggage', baggageAdded]);
  }
  const extraOptions = extras.map(([firstLine,secondLine,price,action,on]) => `<label class="extra-choice">
    <span>${firstLine}<br>${secondLine ? secondLine + ' ' : ''}<span class="extra-price">+ ${money(price)}</span></span>
    <input type="checkbox" data-action="${action}" data-id="${f.id}" data-focus="${action}-${f.id}" ${on ? 'checked' : ''}>
  </label>`).join('');
  const operator = f.operator || 'Level.Travel';
  const operatorIcon = f.operator ? 'biblio' : 'level';
  const transfer = privateTransfer ? 'Индивидуальный трансфер' : 'Групповой трансфер включен';
  const price = quote(f);
  return `<article class="flight-card${mobile ? '' : ' desktop-flight-card'}" data-flight="${f.id}">
    ${f.badge ? `<span class="flight-badge">${f.badge}</span>` : ''}
    <button type="button" class="flight-card-main flight-details-trigger" data-action="details" data-id="${f.id}" data-focus="details-${f.id}" aria-label="Детали заказа: ${f.outbound}, ${f.outTime}; обратно ${f.back}, ${f.backTime}">
      ${flightLeg(f,false,e)}${flightLeg(f,true,e)}
    </button>
    <div class="flight-offer">
      <div class="flight-offer-info"><span class="flight-operator-mark ${operatorIcon}">${!mobile && operatorIcon === 'level'
        ? '<img src="./assets/desktop-flight-operator-level.svg" alt="">'
        : mobileIcon('flight-operator-' + operatorIcon)}</span>
        <div><p>Тур от ${operator} · 7 ночей в отеле</p><p>Страховка включена · ${transfer} · Моментальное подтверждение</p></div>
      </div>
      ${extraOptions ? `<div class="flight-extras${returnBaggageOnly ? ' return-baggage' : ''}">${extraOptions}</div>` : ''}
      <div class="offer-buttons">
        <div><strong class="offer-price">${money(price)}</strong><span class="flight-offer-cashback">${mobileIcon('cashback')}Кешбэк + ${formatNumber(Math.floor(price / 100))}</span></div>
        <div class="cart-offer-actions">
          ${cart.entry(f.id, price, basketIcon, inCart, { compact: mobile })}
          <button type="button" class="button primary small" data-action="details" data-id="${f.id}" data-focus="start-booking-${f.id}" aria-haspopup="dialog" ${iconBooking ? 'aria-label="Забронировать" title="Забронировать"' : ''}>
            ${iconBooking ? `<span class="cart-action-icon">${headerIcon('orders')}</span>` : 'Забронировать'}
          </button>
        </div>
      </div>
    </div>
  </article>`;
}
function flightResults() {
  const elapsed = flightLoadingElapsed();
  if (elapsed < flightLoadingResultsMs) return flightResultsLoading(elapsed);
  const flights=matchingFlights(state);
  return flights.length ? flights.map(flightCard).join('') : `<section class="flights-empty" aria-live="polite"><div><h2>Ни один перелет не попал под фильтры</h2><p>Под ваши фильтры не подошло ни одного предложения.<br>Поищите на другие даты или просто сбросьте фильтр</p></div><button type="button" class="button primary" data-action="reset-filters">Сбросить все фильтры</button></section>`;
}
function flightLoadingElapsed() {
  return flightLoadingStartedAt === null ? Infinity : performance.now() - flightLoadingStartedAt;
}
function flightLoadingOperator(elapsed) {
  return flightLoadingOperators[Math.min(Math.floor(elapsed / flightLoadingOperatorMs), flightLoadingOperators.length - 1)];
}
function flightFiltersLoading(elapsed) {
  return `<section class="flight-filter-loading" data-flight-filter-loading><p role="status">Загружаем фильтры</p><div class="flight-filter-progress" aria-hidden="true"><img src="./assets/flight-loading-track.svg" alt=""><span class="flight-loading-fill" style="--duration:${flightLoadingFiltersMs}ms;--elapsed:${elapsed}ms"><img src="./assets/flight-loading-fill.svg" alt=""></span></div></section>`;
}
function flightResultsLoading(elapsed) {
  const skeletonLeg = `<div class="flight-skeleton-leg"><div class="flight-skeleton-heading"><i></i><i></i></div><div class="flight-skeleton-route"><i></i><i></i><i></i></div></div>`;
  const skeletonCard = `<div class="flight-skeleton" aria-hidden="true"><div class="flight-skeleton-legs">${skeletonLeg.repeat(2)}</div><div class="flight-skeleton-summary"><div class="flight-skeleton-heading"><i></i><i></i></div><div class="flight-skeleton-options"><i></i><i></i></div><div class="flight-skeleton-price"><i></i><i></i></div></div></div>`;
  return `<div class="flight-results-loading" data-flight-results-loading><span class="flight-loading-fill" aria-hidden="true" style="--duration:${flightLoadingResultsMs}ms;--elapsed:${elapsed}ms"></span><p role="status">Получаем рейсы от <strong data-flight-loading-operator>${flightLoadingOperator(elapsed)}…</strong></p></div>${skeletonCard.repeat(3)}`;
}
function startFlightLoading() {
  if (ui.step !== 0 || performance.getEntriesByType('navigation')[0]?.type !== 'reload') return;
  flightLoadingStartedAt = performance.now();
  flightLoadingOperators.slice(1).forEach((operator, index) => {
    setTimeout(() => {
      const label = app.querySelector('[data-flight-loading-operator]');
      if (label) label.textContent = operator + '…';
    }, flightLoadingOperatorMs * (index + 1));
  });
  setTimeout(() => {
    const placeholder = app.querySelector('[data-flight-filter-loading]');
    if (placeholder) placeholder.outerHTML = mobileFlights() ? mobileFlightFilters() : filters();
  }, flightLoadingFiltersMs);
  setTimeout(() => {
    flightLoadingStartedAt = null;
    const results = app.querySelector('[data-flight-results-loading]')?.parentElement;
    if (results) results.innerHTML = flightResults();
  }, flightLoadingResultsMs);
}
function saveSearchButton() {
  return `<button type="button" class="save-search" data-action="save-search" data-saved="${!!state.searchSaved}" aria-label="${state.searchSaved ? 'Убрать из избранного' : 'Сохранить поиск'}">
    <img src="./assets/save-search-heart.svg" alt="">
    <span class="save-search-default" aria-hidden="true">Сохранить поиск</span>
    <span class="save-search-saved" aria-hidden="true">Поиск в избранном</span>
    <span class="save-search-remove" aria-hidden="true">Убрать из избранного</span>
  </button>`;
}
function mobileFlightFilters() {
  const defaults = freshState().filters;
  const changed = key => JSON.stringify(state.filters[key]) !== JSON.stringify(defaults[key]);
  const chip = (key,label) => {
    const all = key === 'all';
    const active = all ? Object.keys(defaults).some(changed) : changed(key);
    const canClear = active && !all;
    const open = `<button type="button" class="${canClear ? 'mobile-filter-open' : `mobile-filter-chip${active ? ' is-filtered' : ''}`}" data-action="open-mobile-filters" data-filter-key="${key}" data-focus="mobile-filter-${key}" aria-haspopup="dialog">${all ? mobileIcon(active ? 'filter-active' : 'filter') : ''}${label}${!all && !active ? mobileIcon('filter-chevron') : ''}</button>`;
    if (!canClear) return open;
    return `<div class="mobile-filter-chip is-filtered">${open}<button type="button" class="mobile-filter-clear" data-action="clear-quick-filter" data-filter-key="${key}" aria-label="Сбросить фильтр «${label}»">${mobileIcon('filter-clear')}</button></div>`;
  };
  return `<div class="mobile-filter-chips">${chip('all','Фильтры')}${Object.entries(QUICK_FILTERS).map(([key,label]) => chip(key,label)).join('')}</div>`;
}
function flightsPage() {
  const elapsed = flightLoadingElapsed();
  const mobile = mobileFlights();
  const filterContent = elapsed < flightLoadingFiltersMs ? flightFiltersLoading(elapsed) : mobile ? mobileFlightFilters() : filters();
  const resultContent = `<div class="flights-list">${flightResults()}</div>`;
  if (mobile) return filterContent + resultContent;
  return `<div class="flights-layout"><div class="desktop-flight-filters">${saveSearchButton()}${filterContent}</div><div class="flight-results">${tourPreview(false)}${resultContent}</div></div>`;
}
function cheapestFlight() {
  const flights = matchingFlights(state);
  return (flights.length ? flights : FLIGHTS).reduce((cheapest, f) => quote(f) < quote(cheapest) ? f : cheapest);
}
function tourPreview(mobile, order = null) {
  const size = mobile ? 'mobile' : 'desktop';
  const price = order ? money(order.amount) : mobileOrderStep() ? money(checkoutTotals().total) : `от ${money(quote(cheapestFlight()))}`;
  const heading = order
    ? `<h2>${esc(order.title)}</h2>`
    : `<div><h2>Ozkaymak Falez Hotel</h2><p>${['Анталья, Турция', '13 ноя, пт — 20 ноя, пт', '2 взрослых'].join(mobile ? '<br>' : ' · ')}</p></div><button type="button" data-lodging-info="hotel" aria-label="Информация об отеле Ozkaymak Falez Hotel">${img('lodging','imgFrame','hotel-photo')}</button>`;
  return `<section class="${size}-tour-preview${order ? ' cart-order-preview' : ''}" aria-label="${order ? 'Ваш заказ' : 'Тур'}"><div class="${size}-tour-hotel">${heading}</div><div class="${size}-tour-price"><div><strong>${price}</strong><p>Проверка цены через <span data-timer>${priceTimerText()}</span></p></div><button type="button" class="button secondary small" data-action="tour-preview-details" data-focus="tour-preview-details">Детали заказа</button></div></section>`;
}
const cartBookingFeedback = { invalid: new Set(), errors: {} };
const bookingData = () => cart.isBooking() ? cart.bookingData() : state;
const bookingFeedback = () => cart.isBooking() ? cartBookingFeedback : ui;

const saveBooking = () => cart.isBooking() ? cart.saveBooking() : save();

function touristNumber(index) {
  return cart.isBooking() ? index % 2 + 1 : index + 1;
}

function bookingFieldMessage(code) {
  if (code === 'duplicate' && cart.isBooking()) return 'Этот документ уже указан у другого туриста';
  return FIELD_ERRORS[code] || '';
}

function field(path, label, { hint = '', required = true, inputMode = 'text', type = 'text', maxLength = 100, pattern = '', autocomplete = 'off' } = {}) {
  const { invalid: invalidFields, errors } = bookingFeedback();
  const value = path.split('.').reduce((obj,key)=>obj?.[key],bookingData()) || '';
  const invalid = invalidFields.has(path);
  const error = invalid ? bookingFieldMessage(errors[path]) : '';
  const key = path.replaceAll('.', '-');
  const describedBy = error ? 'error-' + key : hint ? 'hint-' + key : '';
  return `<div class="field-wrap ${error ? 'has-error' : ''}"><label class="field ${invalid ? 'invalid' : ''}"><input name="${path}" data-field="${path}" value="${esc(value)}" placeholder=" " type="${type}" inputmode="${inputMode}" ${required ? 'required' : ''} maxlength="${maxLength}" ${pattern ? `pattern="${pattern}"` : ''} autocomplete="${autocomplete}" aria-label="${label}" ${invalid ? 'aria-invalid="true"' : ''} ${describedBy ? `aria-describedby="${describedBy}"` : ''}><span class="field-label">${label}</span></label><span class="field-error" id="error-${key}" ${error ? '' : 'hidden'}>${error}</span>${hint ? `<span class="field-hint" id="hint-${key}" ${error ? 'hidden' : ''}>${hint}</span>` : ''}</div>`;
}
function refreshFieldFeedback(input) {
  const path = input.dataset.field;
  const { invalid: invalidFields, errors } = bookingFeedback();
  const code = bookingErrors(bookingData())[path];
  if (code) errors[path] = code;
  else { invalidFields.delete(path); delete errors[path]; }
  const invalid = invalidFields.has(path), error = invalid ? bookingFieldMessage(code) : '';
  const wrap = input.closest('.field-wrap');
  wrap.classList.toggle('has-error', Boolean(error));
  input.closest('.field').classList.toggle('invalid', invalid);
  if (invalid) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  const errorNode = wrap.querySelector('.field-error'), hint = wrap.querySelector('.field-hint');
  errorNode.textContent = error; errorNode.hidden = !error;
  if (hint) hint.hidden = Boolean(error);
  const description = error ? errorNode.id : hint?.id;
  if (description) input.setAttribute('aria-describedby', description); else input.removeAttribute('aria-describedby');
}
function countrySelect(index) {
  const open=ui.countryMenu===index;
  const country=bookingData().tourists[index].citizenship;
  return `<div class="country-selector"><button type="button" class="country-field ${open?'open':''}" role="combobox" aria-label="Гражданство ${touristNumber(index)}-го туриста" aria-expanded="${open}" aria-controls="countries-${index}" aria-haspopup="listbox" data-action="country-toggle" data-tourist="${index}" data-focus="country-${index}"><span><small>Гражданство</small>${esc(country)}</span>${img(open?'citizenship':'tourist','imgChevron','chevron')}</button>${open?`<div class="country-menu" role="listbox" id="countries-${index}" aria-label="Страна гражданства">${COUNTRIES.map((label,i)=>`<button type="button" class="country-option ${country===label?'selected':''}" role="option" aria-selected="${country===label}" tabindex="-1" data-action="country-select" data-tourist="${index}" data-country="${i}">${label}</button>`).join('')}</div>`:''}</div>`;
}
function closeCountry(restoreFocus=false) {
  if(ui.countryMenu===null)return;
  const index=ui.countryMenu;ui.countryMenu=null;
  const button=app.querySelector(`[data-focus="country-${index}"]`);
  app.querySelector('.country-menu')?.remove();
  if(button){button.classList.remove('open');button.setAttribute('aria-expanded','false');button.querySelector('img').src=assets.tourist.imgChevron;}
  if(restoreFocus)button?.focus({preventScroll:true});
}
function focusCountry(index) {
  const option=app.querySelectorAll('.country-menu .country-option')[index];
  option?.focus({preventScroll:true});
  option?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function touristPresets(index) {
  return PRESETS.map((p,i)=>{
    const owner=presetOwner(bookingData(),index,p),disabled=owner!==-1,selected=sameDocument(bookingData().tourists[index],p)&&!disabled,tip=`preset-tip-${index}-${i}`;
    return `<span class="preset-wrap" ${disabled?`tabindex="0" aria-describedby="${tip}"`:''}><button type="button" class="preset ${selected?'selected':''}" data-action="preset" data-tourist="${index}" data-preset="${i}" data-focus="preset-${index}-${i}" ${disabled?`disabled aria-describedby="${tip}"`:''}><small>Загранпаспорт</small><strong>${p.label}</strong></button>${disabled?`<span class="preset-tooltip" id="${tip}" role="tooltip">Уже выбран как ${touristNumber(owner)}-й турист${cart.isBooking() ? ` в ${Math.floor(owner / 2) + 1}-м туре` : ''}</span>`:''}</span>`;
  }).join('');
}
function updateDocumentFeedback() {
  hidePresetNotices();
  app.querySelectorAll('.tourist-presets').forEach(el=>el.innerHTML=touristPresets(Number(el.dataset.tourist)));
  app.querySelectorAll('[data-field$=".passport"][aria-invalid="true"]').forEach(refreshFieldFeedback);
}
function hidePresetNotices(except = null) {
  app.querySelectorAll('.mobile-preset-notice:not([hidden])').forEach(notice=>{
    if(notice!==except)notice.hidden=true;
  });
}
function showPresetNotice(target) {
  if(!mobileBooking())return;
  const preset=target.closest('.preset-wrap[tabindex]');
  if(!preset)return;
  const form=preset.closest('.tourist-form');
  const notice=form.querySelector('.mobile-preset-notice');
  hidePresetNotices(notice);
  notice.textContent=preset.querySelector('.preset-tooltip').textContent;
  notice.hidden=false;
  const anchor=preset.getBoundingClientRect(), bounds=form.getBoundingClientRect();
  const inset=parseFloat(getComputedStyle(form).paddingLeft);
  const left=Math.min(Math.max(inset,anchor.left-bounds.left),bounds.width-inset-notice.offsetWidth);
  notice.style.left=`${left}px`;
  notice.style.top=`${anchor.top-bounds.top-8}px`;
}
function formHasData(section) {
  const values=section.split('.').reduce((obj,key)=>obj[key],bookingData());
  const defaults=section==='buyer'?freshState().buyer:freshState().tourists[0];
  return Object.keys(values).some(key=>String(values[key]??'').trim()!==String(defaults[key]??'').trim());
}
function updateClearButtons() {
  app.querySelectorAll('[data-action="clear-form"]').forEach(button=>{button.hidden=!formHasData(button.dataset.section);});
}
function clearFormButton(section, label) {
  return `<button type="button" class="clear-form" ${formHasData(section)?'':'hidden'} data-action="clear-form" data-section="${section}" data-focus="clear-${section}" aria-label="Очистить форму ${label}">Очистить форму</button>`;
}
function touristForm(index, heading = "h2") {
  const invalid = bookingFeedback().invalid;
  const number = touristNumber(index);
  const t = bookingData().tourists[index], prefix = `tourists.${index}`;
  const mobile = mobileBooking();
  const clearBelow = mobile && !cart.isBooking();
  const clear = clearFormButton(prefix,`${number}-го туриста`);
  return `<section class="panel tourist-form" aria-labelledby="tourist-title-${index}"><div class="tourist-heading"><div class="form-heading-row"><${heading} id="tourist-title-${index}">${number}-й турист</${heading}>${clearBelow ? '' : clear}</div><p class="muted">1 номер · Взрослый · Загранпаспорт</p></div><div class="tourist-presets" data-tourist="${index}">${touristPresets(index)}</div>${mobile ? '<p class="preset-tooltip mobile-preset-notice" role="status" hidden></p>' : ''}<div class="passport-fields">${cart.isBooking() ? '<h4 class="passport-title">Данные загранпаспорта</h4>' : '<h3>Данные загранпаспорта</h3>'}<div class="form-row">${countrySelect(index)}<fieldset class="gender-field ${invalid.has(prefix+'.gender') ? 'invalid' : ''}" aria-label="Пол ${touristNumber(index)}-го туриста" ${invalid.has(prefix+'.gender') ? 'aria-invalid="true"' : ''}>${[['male','Муж','imgTourist'],['female','Жен','imgTourist1']].map(([value,label,asset])=>`<label class="${t.gender === value ? 'checked' : ''}"><input type="radio" name="${prefix}.gender" data-field="${prefix}.gender" ${cart.isBooking() ? `data-focus="${prefix}.gender-${value}"` : ''} value="${value}" ${t.gender === value ? 'checked' : ''} required>${invalid.has(prefix+'.gender') ? img('booking-errors',value==='male'?'imgTourist1':'imgTourist2','gender-icon') : img(t.gender===value ? value==='male'?'tourist-filled':'tourist-female':'tourist',asset,'gender-icon')}<span>${label}</span></label>`).join('')}</fieldset></div><div class="form-row">${field(prefix+'.lastName','Фамилия')}${field(prefix+'.firstName','Имя')}</div><div class="form-row thirds">${field(prefix+'.birth','Дата рождения',{inputMode:'numeric',maxLength:10,pattern:'[0-9]{2}\\.[0-9]{2}\\.[0-9]{4}'})}${field(prefix+'.passport','Номер документа',{maxLength:20})}${field(prefix+'.expiry','Срок действия документа',{inputMode:'numeric',maxLength:10,pattern:'[0-9]{2}\\.[0-9]{2}\\.[0-9]{4}'})}</div></div>${clearBelow ? clear : ''}</section>`;
}
function buyerForm() {
  const mobile = mobileBooking();
  const clear = clearFormButton('buyer','покупателя');
  return `<section class="panel buyer-form" data-node-id="16030:3197"><div class="buyer-heading"><div class="form-heading-row"><h2>Покупатель</h2>${mobile ? '' : clear}</div><p class="muted">Введите данные покупателя. Сюда придет вся информация о туре</p></div><div class="form-row">${field('buyer.firstName','Имя',{autocomplete:'given-name'})}${field('buyer.lastName','Фамилия',{autocomplete:'family-name'})}</div><div class="form-row">${field('buyer.email','Почта',{type:'email',hint:'Для входа и получения документов по туру',autocomplete:'email'})}${field('buyer.phone','Телефон',{type:'tel',hint:'Для быстрого входа и экстренной связи',autocomplete:'tel'})}</div>${mobile ? clear : ''}</section>`;
}
function passportWarning() {
  return `<div class="passport-warning" role="note">${img('tourist','imgWarningTriangle','icon')}<p><strong>Заполняйте данные туристов строго по паспорту.</strong> За исправление ошибки в готовых документах туроператор может запросить доплату</p></div>`;
}
function bookingPage() {
  const mobile = mobileBooking();
  const controls = mobile ? `<div class="mobile-checkout-actions"><button type="submit" form="booking-form" class="button primary next-button">Дальше</button>${timer()}</div>` : `<aside id="order-sidebar" class="order-sidebar">${summary()}</aside>`;
  return `<div class="checkout-layout"><form id="booking-form" class="main-column" novalidate>${mobile ? passportWarning() + buyerForm() : buyerForm() + passportWarning()}${touristForm(0)}${touristForm(1)}</form>${controls}</div>`;
}
function cartBookingForm(groups) {
  return `<form id="cart-booking-form" class="main-column" novalidate>
    ${buyerForm()}
    ${passportWarning()}
    ${groups.map(({ id, heading }, index) => `<section class="booking-tour" aria-labelledby="${id}">
      ${heading}
      ${touristForm(index * 2, 'h3')}
      ${touristForm(index * 2 + 1, 'h3')}
    </section>`).join('')}
  </form>`;
}
function sectionOpen(key, defaultValue = false) { return ui.sections[ui.step+'-'+key] ?? defaultValue; }
function summarySection(key, label, content, defaultOpen = ui.step === 3) {
  const open = sectionOpen(key,defaultOpen || ui.step === 3);
  const arrow = mobileOrderStep() && open ? img('booking-summary','imgChevron1','chevron') : chevron(open);
  return `<section class="summary-section"><h3><button type="button" data-action="accordion" data-section="${key}" data-focus="accordion-${key}" aria-expanded="${open}" aria-controls="summary-${key}">${label}${arrow}</button></h3><div id="summary-${key}" class="summary-section-content" ${open ? '' : 'hidden'}>${content}</div></section>`;
}
function summaryTour(f, modal = false, showAll = false, extras = null) {
  const transfer = f && (f.includedPrivateTransfer || (extras ? extras.privateTransfer : modal ? state.flightExtras[f.id].privateTransfer : transferSelected(state.services)));
  const confirmationRow = ['imgInstant','Моментальное подтверждение'];
  const hotelNightsRow = ['imgHotel','7 ночей в отеле'];
  const rows = [
    ['imgTour','Тур от ' + (f?.operator || 'Level.Travel')],
    ['imgPin','Анталья, Турция'],
    ['imgCalendar','13 ноя, пт — 20 ноя, пт'],
    modal ? hotelNightsRow : confirmationRow,
    ['imgTourist','2 взрослых'],
    ['imgInsurance','Страховка включена'],
    ['imgTransfer',transfer ? 'Индивидуальный трансфер' : 'Групповой трансфер'],
    modal ? confirmationRow : hotelNightsRow,
  ];
  const brief = !modal && !showAll && ui.step >= 1, more = sectionOpen('tour-more');
  const secondary = ([asset]) => ['imgTour','imgInstant','imgHotel'].includes(asset);
  const row = ([asset,text]) => `<div>${asset==='imgTransfer'&&transfer?img('modal-transfer','imgPrivateTransfer','icon'):icon(asset)}<strong>${text}</strong></div>`;
  return `<div class="summary-tour">${rows.filter(item=>!brief || !secondary(item)).map(row).join('')}${brief ? `<div id="summary-tour-more" class="summary-tour-more" ${more ? '' : 'hidden'}>${rows.filter(secondary).map(row).join('')}</div><button type="button" class="summary-show-all" data-action="tour-more" data-focus="tour-more" aria-expanded="${more}" aria-controls="summary-tour-more">${more ? 'Скрыть' : 'Показать всё'}${chevron(more)}</button>` : ''}</div>`;
}
const shortDuration = minutes => [Math.floor(minutes / 60) ? Math.floor(minutes / 60) + ' ч' : '', minutes % 60 ? minutes % 60 + ' м' : ''].filter(Boolean).join(' ');
function flightLabel(flight, back) {
  const number = back ? flight.backNumber : flight.outboundNumber;
  return FLIGHT_TYPE_LABELS[flightLegType(flight, back)] + ' рейс' + (number ? ' ' + number : '');
}
function summaryFlight(f, back, extras = state.flightExtras[f.id]) {
  const ctx = back ? 'summary-return' : 'summary-outbound';
  const hand = back ? f.handBack : f.handOut;
  const baggageWeight = baggageAllowances(f, extras)[Number(back)];
  const date = back ? '20 ноя, пт' : '13 ноя, пт';
  const airport = 'Анталья, Анталья, AYT';
  const row = (asset, title, caption = '') => `<div class="summary-flight-row">${img(ctx,asset,'icon')}<div><strong>${title}</strong>${caption ? `<p class="muted">${caption}</p>` : ''}</div></div>`;
  const stop = (asset, time, place, day = date) => row(asset,`${time}, ${day}`,place);
  let connection = '';
  if (back && f.transfer) {
    const { arrival, departure } = returnStopover(f);
    const airport = STOPOVER_AIRPORT.city + ', ' + STOPOVER_AIRPORT.name;
    const transfer = `Пересадка, ${f.transfer}`;
    connection = mobileOrderStep()
      ? stop('imgPlane1',clockText(arrival),airport) + row('imgFrame',transfer) + stop('imgPlane',clockText(departure),airport)
      : row('imgFrame',transfer,airport);
  }
  const airline = back ? f.back : f.outbound;
  return `<div class="summary-flight"><div class="summary-airline">${airlineImage(airline,'summary-airline-logo')}<div><strong>${airline === 'S7' ? 'S7 Airlines' : airline}</strong><p class="muted">${flightLabel(f, back)} · Эконом · ${back && f.transfer ? '1 пересадка' : 'Прямой'} · ${back ? f.backDuration : f.outDuration || '5 ч 10 м'} в пути</p></div></div>${stop('imgPlane',back ? f.backTime : f.outTime,back ? airport : 'Москва, '+f.outAirport)}${connection}${stop('imgPlane1',back ? f.backArrival : f.outArrival,back ? 'Москва, '+f.backAirport : airport,back && arrivesNextDay(f) ? '21 ноя, сб' : date)}${row('imgCabin',`Ручная кладь${hand ? ' '+hand : ''}`,`1 место${hand ? ' до '+hand+'/чел.' : '/чел.'}${!back && hand ? ' не более 55x40x23 см' : ''}`)}<div class="summary-flight-row ${baggageWeight ? '' : 'pale'}">${baggageWeight?img(back?'modal-return':'modal-outbound','imgLuggage1','icon'):img(ctx,'imgLuggage','icon')}<strong>${baggageText(baggageWeight)}</strong></div></div>`;
}
function bookingTourSections(flight, tour, title, tourists, route) {
  const stage = tourists ? route : 'booking';
  const key = `cart-${stage}-${tour.number}-${flight.id}-tour`;
  return summarySection(key, title, cartTourSections(flight, tour, { booking: true, tourists, stage }), stage === 'pay');
}
const cartTourTabSelection = new Map();
function cartTourSections(f, tour, { booking = false, tourists, stage } = {}) {
  const scope = `cart-${stage ? stage + '-' : ''}${tour.number}-${f.id}`;
  const extras = tour.extras ?? {};
  const selected = cartTourTabSelection.get(scope) ?? 'tour';
  const outbound = summaryFlight(f, false, extras);
  const inbound = summaryFlight(f, true, extras);
  const sections = [
    ['tour', 'Тур', summaryTour(f, false, true, extras)],
    ['accommodation', 'Проживание', lodging(true, scope)],
    ...booking
      ? [['flights', 'Перелёт', outbound + inbound]]
      : [['outbound', 'Перелёт туда', outbound], ['return', 'Перелёт обратно', inbound]],
  ];
  if (tourists) sections.push(['tourists', 'Туристы', touristsSummary(tourists)]);
  return `<div class="cart-tour-details">
    <div class="cart-tour-tabs" role="tablist" aria-label="Детали тура" data-cart-tour-tabs="${scope}">
      ${sections.map(([key, label]) => `<button type="button" class="clear-form" role="tab" id="${scope}-tab-${key}" aria-controls="${scope}-panel-${key}" aria-selected="${key === selected}" tabindex="${key === selected ? 0 : -1}" data-cart-tour-tab="${key}">${label}</button>`).join('')}
    </div>
    ${sections.map(([key, , content]) => `<div class="cart-tour-tab-panel" id="${scope}-panel-${key}" role="tabpanel" aria-labelledby="${scope}-tab-${key}" tabindex="0" ${key === selected ? '' : 'hidden'}>${content}</div>`).join('')}
  </div>`;
}
function selectCartTourTab(tab) {
  const list = tab.closest('[data-cart-tour-tabs]');
  cartTourTabSelection.set(list.dataset.cartTourTabs, tab.dataset.cartTourTab);
  for (const button of list.querySelectorAll('[data-cart-tour-tab]')) {
    const active = tab === button;
    button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
    document.getElementById(button.getAttribute('aria-controls')).hidden = !active;
  }
}
function touristsSummary(tourists = state.tourists) {
  return tourists.map(t=>`<div class="summary-person"><strong>${esc([t.firstName,t.lastName].filter(Boolean).join(' '))}</strong><p class="muted">${[t.gender ? t.gender === 'male' ? 'Муж.' : 'Жен.' : '',t.birth,t.passport,t.expiry].filter(Boolean).map(esc).join(' · ')}</p></div>`).join('');
}
function additionalSummary() {
  const s=state.services;
  return `${s.joint ? `<div><strong>Совместный заказ</strong><p class="muted">${s.jointType === 'first' ? 'Первый заказ · '+s.jointCount+' заказа' : 'Дополнительные заказы'+(s.jointOrder ? ' · '+esc(s.jointOrder) : '')}</p></div>` : ''}${s.wishes ? `<div><strong>Пожелания к заказу</strong><p class="muted">${s.selectedWishes.map(i=>esc(WISHES[i])).join('. ')}${s.comment ? '. '+esc(s.comment) : ''}</p></div>` : ''}`;
}
function priceBreakdown(t, compact = false, priceLabel = 'Цена тура') {
  const fees = compact ? t.subtotal - t.flight : 0;
  const additions = compact ? [] : t.additions;
  return `<div class="price-rows"><div><span class="muted">${priceLabel}</span><strong>${money(t.flight)}</strong></div><div><span class="muted">Доплаты и сборы</span><strong>${money(fees)}</strong></div>${additions.map(([label,price])=>`<div><span class="muted">${label}</span><strong>${money(price)}</strong></div>`).join('')}${t.points ? `<div><span class="muted">Баллы Level.Travel</span><strong>− ${money(t.points)}</strong></div>` : ''}${t.promoDiscount ? `<div><span class="muted">Промокод</span><strong>− ${money(t.promoDiscount)}</strong></div>` : ''}<div><span class="muted">Кешбэк</span><strong>+ ${new Intl.NumberFormat('ru-RU').format(t.cashback)}</strong></div></div>`;
}
function priceTimerText() {
  const seconds=priceCheckSeconds(state.priceCheckStartedAt);
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
function timer() { return `<p class="price-timer">${mobileOrderStep() ? mobileIcon('booking-clock') : icon('imgClock')}<span>Проверка цены через <span data-timer>${priceTimerText()}</span></span></p>`; }
function modalPriceBreakdown(f) {
  const extras=state.flightExtras[f.id],rows=[['Стоимость тура',f.price]];
  rows.push(...baggageAdditions(f, extras));
  if(extras.privateTransfer)rows.push(['Индивидуальный трансфер',quotedTransfer(f)]);
  return `<div class="price-rows">${rows.map(([label,price])=>`<div><span class="muted">${label}</span><strong>${money(price)}</strong></div>`).join('')}</div>`;
}
function mobileOrderSummary(f = null) {
  const offer = f || cheapestFlight();
  const price = quote(offer);
  const priceRows = `<div class="price-rows"><div><span class="muted">Цена тура</span><strong>${money(offer.price)}</strong></div><div><span class="muted">Доплаты и сборы</span><strong>${money(price - offer.price)}</strong></div><div><span class="muted">Кешбэк</span><strong>+ ${formatNumber(Math.floor(price / 100))}</strong></div></div>`;
  return `<div class="summary-card">${summarySection('tour','Тур',summaryTour(f,!!f),true)}${summarySection('accommodation','Проживание',lodging(true),true)}${summarySection('price','Стоимость',priceRows,true)}<div class="summary-total"><strong>Итого</strong><strong class="total-amount">${money(price)}</strong></div></div>`;
}
function buyerSummary(buyer = state.buyer) {
  return `<strong>${esc(buyer.firstName+' '+buyer.lastName)}</strong><p class="muted">${esc(buyer.email)} · ${esc(buyer.phone)}</p>`;
}
function mobileCheckoutSummary() {
  const f = selectedFlight(state);
  const price = totals(state);
  const booking = mobileBooking();
  return `<div class="summary-card">
    ${summarySection('tour','Тур',summaryTour(f,false,true),true)}
    ${summarySection('accommodation','Проживание',lodging(true))}
    ${summarySection('outbound','Перелёт туда',summaryFlight(f,false))}
    ${summarySection('return','Перелёт обратно',summaryFlight(f,true))}
    ${booking ? '' : summarySection('tourists','Туристы',touristsSummary()) + summarySection('buyer','Покупатель',buyerSummary())}
    ${mobilePayment() ? summarySection('additional','Дополнительно',additionalSummary()) : ''}
    ${summarySection('price','Стоимость',priceBreakdown(price,booking),!booking)}
    <div class="summary-total"><strong>Итого</strong><strong class="total-amount">${money(price.total)}</strong></div>
  </div>`;
}
function summary({ modalFlight = null } = {}) {
  const f = modalFlight || selectedFlight(state), t = totals(state), isModal = !!modalFlight;
  let sections = summarySection('tour','Тур',summaryTour(f,isModal),true) + summarySection('accommodation','Проживание',lodging(true),isModal || ui.step === 1);
  if (!isModal) {
    if (ui.step === 1) sections += summarySection('flights','Перелёт',summaryFlight(f,false)+summaryFlight(f,true));
    else sections += summarySection('outbound','Перелёт туда',summaryFlight(f,false)) + summarySection('return','Перелёт обратно',summaryFlight(f,true)) + summarySection('tourists','Туристы',touristsSummary()) + summarySection('buyer','Покупатель',buyerSummary());
    if (ui.step === 3) sections += summarySection('additional','Дополнительно',additionalSummary());
  }
  const modalTotal = quote(f);
  sections += summarySection('price','Стоимость',isModal ? modalPriceBreakdown(f) : priceBreakdown(t),isModal || ui.step === 2);
  const total = isModal ? modalTotal : t.total;
  const action = isModal ? 'choose-flight' : ui.step === 1 ? 'booking-next' : 'services-next';
  const label = isModal ? 'Начать бронирование' : ui.step === 1 ? 'Дальше' : 'Перейти к оплате';
  return `<div class="summary-card">${sections}<div class="summary-total"><strong>Итого</strong><strong class="total-amount">${money(total)}</strong></div></div>${ui.step !== 3 || isModal ? `<button type="${ui.step === 1 && !isModal ? 'submit' : 'button'}" ${ui.step === 1 && !isModal ? 'form="booking-form"' : ''} class="button primary next-button" data-action="${action}" ${isModal ? `data-id="${f.id}"` : ''}>${label}</button>` : ''}${timer()}`;
}
function serviceIcon(name) {
  if (name === 'transfer') return `<span class="service-icon">${img('service-transfer','imgImage','service-raster')}</span>`;
  if (name === 'priority') return `<span class="service-icon priority-icon">${img('icon-priority','imgImage')}</span>`;
  if (name === 'flowers') return `<span class="service-icon">${img('icon-flowers','imgImage','service-raster')}</span>`;
  if (name === 'insurance') return `<span class="service-icon insurance-icon">${img('icon-insurance','imgImage')}</span>`;
  if (name === 'joint') return `<span class="service-icon joint-icon">${img('icon-joint','imgImage','joint-base')}${img('icon-joint','imgVector','joint-tint')}</span>`;
  return `<span class="service-icon wishes-icon">${img('icon-wishes','imgImage','heart-base')}${img('icon-wishes','imgVector','heart-vector')}${img('icon-wishes','imgVector','heart-vector')}${img('icon-wishes','imgVector1','heart-vector heart-highlight')}</span>`;
}
const serviceTourNumber = control => Number(control.closest('[data-service-tour]')?.dataset.serviceTour);
const activeServices = control => cart.isServices() ? cart.servicesFor(serviceTourNumber(control)) : state.services;
const transferKey = (direction, tourNumber) => tourNumber ? `${tourNumber}-${direction}` : direction;
const saveServices = () => cart.isServices() ? cart.saveBooking() : save();

function serviceCard({ services, tourNumber, tourLabel }, key, title, description, price = '', extra = '', alwaysExtra = false) {
  const enabled = services[key];
  const scope = tourNumber ? ` data-service-tour="${tourNumber}"` : '';
  const icon = serviceIcon(key);
  const copy = `<h3>${title}</h3><p>${description}</p>`;
  const content = (enabled || alwaysExtra) && extra ? `<div class="service-extra">${extra}</div>` : '';
  const toggle = switchButton(enabled,'service-toggle',tourLabel ? `${title}, ${tourLabel}` : title,`data-service="${key}"`);
  const controls = `<div class="service-price-switch">${price ? `<strong>${price}</strong>` : ''}${toggle}</div>`;
  if(mobileServices()) {
    const header = `<div class="mobile-service-header"><div class="service-copy">${copy}${alwaysExtra ? content : ''}</div>${price ? icon : `<div class="mobile-service-side">${icon}${toggle}</div>`}</div>`;
    return `<section class="service-card" data-service="${key}"${scope}>${header}${price ? controls : ''}${alwaysExtra ? '' : content}</section>`;
  }
  return `<section class="service-card" data-service="${key}"${scope}>${icon}<div class="service-copy">${copy}${content}</div>${controls}</section>`;
}
function transferOptions(direction, label, services, tourNumber) {
  const key = transferKey(direction, tourNumber);
  const expanded=ui.transferExpanded[key] || services[direction] >= 3;
  const vehicles=expanded ? VEHICLES : VEHICLES.slice(0,3);
  return `<div class="vehicle-options" data-transfer-direction="${direction}"><strong>${label}</strong><div class="vehicle-list" id="vehicles-${key}">${vehicles.map((v,i)=>`<label class="vehicle-choice"><input type="checkbox" data-vehicle="${direction}" data-focus="vehicle-${key}-${i}" value="${i}" ${services[direction]===i ? 'checked' : ''}><span>${v.name}</span><span class="muted">+ ${money(v.price)}</span></label>`).join('')}</div>${expanded ? '' : `<button type="button" class="more-vehicles" data-action="expand-transfer" data-direction="${direction}" aria-controls="vehicles-${key}" aria-expanded="false">Показать ещё 5 вариантов ${img('service-transfer','imgChevron1','tiny-chevron')}</button>`}</div>`;
}
function jointCountSelect() {
  const open=ui.jointCountOpen, count=state.services.jointCount;
  return `<div class="joint-count-selector"><button type="button" class="joint-count ${open?'open':''}" role="combobox" aria-label="Общее число заказов" aria-expanded="${open}" aria-controls="joint-count-options" aria-haspopup="listbox" data-action="joint-count-toggle" data-focus="joint-count"><span><small>Общее число заказов</small><span>${count} заказа</span></span>${img(open?'citizenship':'tourist','imgChevron','chevron')}</button>${open?`<div class="joint-count-menu" role="listbox" id="joint-count-options" aria-label="Количество заказов">${JOINT_COUNTS.map(n=>`<button type="button" class="joint-count-option ${count===n?'selected':''}" role="option" aria-selected="${count===n}" tabindex="-1" data-action="joint-count-select" data-count="${n}">${n} заказа</button>`).join('')}</div>`:''}</div>`;
}
function closeJointCount(restoreFocus=false) {
  if(!ui.jointCountOpen)return;
  ui.jointCountOpen=false;
  const button=app.querySelector('[data-focus="joint-count"]');
  app.querySelector('.joint-count-menu')?.remove();
  if(button){button.classList.remove('open');button.setAttribute('aria-expanded','false');button.querySelector('img').src=assets.tourist.imgChevron;}
  if(restoreFocus)button?.focus({preventScroll:true});
}
function focusJointCount(index) {
  app.querySelectorAll('.joint-count-option')[index]?.focus({preventScroll:true});
}
function serviceCards({ services: s = state.services, flight = selectedFlight(state), tourNumber, tourLabel } = {}) {
  const card = (...args) => serviceCard({ services: s, tourNumber, tourLabel }, ...args);
  const chosenTransfer = mobileServices() && transferCost(s);
  const transferPrice = chosenTransfer ? money(chosenTransfer) : 'от '+money(VEHICLES[CHEAPEST_VEHICLE_INDEX].price);
  const joint=`<div class="joint-choices" role="radiogroup" aria-label="Вариант совместного заказа">
    <label class="joint-first"><input type="radio" name="joint-type" value="first" data-joint-type data-focus="joint-first" ${s.jointType==='first'?'checked':''}><span>Первый заказ</span></label>
    ${s.jointType==='first' ? jointCountSelect() : ''}
    <label class="joint-other"><input type="radio" name="joint-type" value="additional" data-joint-type data-focus="joint-additional" ${s.jointType==='additional'?'checked':''}><span>Дополнительные заказы</span></label>
    ${s.jointType==='additional' ? `<div class="joint-order"><input class="joint-order-input" type="text" inputmode="numeric" data-joint-order data-focus="joint-order" value="${esc(s.jointOrder)}" placeholder="Номер первого заказа" autocomplete="off" aria-label="Номер первого заказа"></div>` : ''}
  </div>`;
  const wishes=`<p>Мы не можем гарантировать выполнение пожеланий, но обязательно передадим ваш комментарий туроператору при бронировании</p><div class="wish-options">${WISHES.map((w,i)=>`<label><input type="checkbox" data-wish="${i}" ${s.selectedWishes.includes(i)?'checked':''}>${w}</label>`).join('')}</div><textarea data-comment aria-label="Другие пожелания к заказу" placeholder="Есть какие-либо другие пожелания? Напишите здесь" maxlength="2000">${esc(s.comment)}</textarea>`;
  const insurance=`<button type="button" class="text-link" data-excluded="insurance-pdf">Полные условия</button><p>Приобретая полис по программе "Страховка от невыезда" вы подтверждаете ознакомление с <a href="#" class="text-link inline" data-excluded="legal-document">ключевым информационным документом и с условиями страхования</a>.</p>`;
  return [
    flight.includedPrivateTransfer ? '' : card('transfer','Индивидуальный трансфер','Быстрее, комфортнее и безопаснее группового. Идеально для поездки с ребенком',transferPrice,transferOptions('toHotel', 'В отель', s, tourNumber) + transferOptions('toAirport', 'В аэропорт', s, tourNumber)),
    card('priority','Приоритетное обслуживание','Ваши вопросы до и во время поездки получают приоритетный статус, а это означает ускоренную работу и минимальное время ответа 24/7. С этой опцией можно оперативно вносить изменения, добавлять услуги (продление проживания, замена билетов) и быстро получать поддержку в любых нестандартных ситуациях (в отеле, в случае опоздания на рейс и других). «Приоритетное обслуживание» даёт вам уверенность и спокойствие в поездке.','949 ₽'),
    card('insurance','Страховка от невыезда','Страховая компания компенсирует стоимость тура, если вы вынуждены вернуться, не сможете полететь из-за болезни у вас или ваших родственников (кроме короновирусной инфекции), чрезвычайного положения и других факторов. Максимальная страховая сумма по полису равна сумме тура, но не более 500 000 рублей на тур.','7 886 ₽',insurance,true),
    card('flowers','Букет из 11 роз в аэропорту','Цветы с доставкой в аэропорт','10 084 ₽'),
    tourNumber ? '' : card('joint','Совместный заказ','Отель совместно с другим заказом.<br>Если у вас несколько заказов, мы постараемся сделать всё, чтобы вам было удобнее проводить время вместе','',joint),
    card('wishes','Пожелания к заказу','Нужно добавить какую-либо информацию к заказу?','',wishes),
  ].join('');
}
function servicesPage() {
  return `<div class="checkout-layout"><div class="main-column">${serviceCards()}</div>${mobileServices() ? `<div class="mobile-checkout-actions"><button type="button" class="button primary next-button" data-action="services-next">Перейти к оплате</button>${timer()}</div>` : `<aside id="order-sidebar" class="order-sidebar">${summary()}</aside>`}</div>`;
}
const paymentData = () => cart.isPayment() ? cart.paymentData() : state;
const checkoutTotals = () => cart.isPayment() ? cart.paymentTotals() : totals(state);
const savePayment = () => cart.isPayment() ? cart.saveBooking() : save();
let cartPaymentUI;
function paymentUI() {
  if (!cart.isPayment()) return ui;
  if (!cartPaymentUI) {
    const data = cart.paymentData();
    data.finance = { ...FINANCE_DEFAULTS, ...data.finance };
    cartPaymentUI = {
      paymentTab: data.paymentTab ?? 'now',
      paymentMethod: data.paymentMethod ?? 'sbp',
      rewardsTab: data.rewardsTab ?? 'points',
      pointsDraft: data.pointsDraft ?? '',
      promoDraft: data.promoDraft ?? '',
      rewardsErrors: { points: '', promo: '' },
      afterPaymentOpen: false,
      card: { number: '', expiry: '', code: '' },
    };
  }
  return cartPaymentUI;
}

function cardField(key,label,maxLength,inputMode='numeric') {
  return `<label class="field"><input type="text" data-card="${key}" value="${esc(paymentUI().card[key])}" placeholder=" " inputmode="${inputMode}" maxlength="${maxLength}" autocomplete="off" aria-label="${label}"><span class="field-label">${label}</span></label>`;
}
function rewardInput(kind,label,value) {
  const error=paymentUI().rewardsErrors[kind];
  return `<label class="field rewards-field ${error?'invalid':''}"><input data-${kind} data-focus="rewards-input-${kind}" value="${esc(value)}" type="text" inputmode="${kind==='points'?'numeric':'text'}" placeholder=" " aria-label="${label}" ${error?`aria-invalid="true" aria-describedby="reward-error-${kind}"`:''} maxlength="${kind==='points'?9:100}" autocomplete="off" spellcheck="false"><span class="field-label">${label}</span></label>`;
}
function rewardForm(kind,label,value,button) {
  const error=paymentUI().rewardsErrors[kind];
  const input=rewardInput(kind,label,value);
  const submit=`<button class="button primary" type="submit">${button}</button>`;
  const feedback=`<span class="rewards-error" id="reward-error-${kind}" role="alert" ${error?'':'hidden'}>${error}</span>`;
  return `<form id="${kind}-form" class="rewards-form" novalidate>${mobilePayment() ? input+feedback+submit : `<div class="rewards-row">${input}${submit}</div>${feedback}`}</form>`;
}
function setRewardsError(kind,message) {
  paymentUI().rewardsErrors[kind]=message;
  const form=app.querySelector(`#${kind}-form`);
  if(!form)return;
  const input=form.querySelector('input'), error=form.querySelector('.rewards-error');
  input.closest('.field').classList.toggle('invalid',!!message);
  if(message){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby',error.id);}
  else {input.removeAttribute('aria-invalid');input.removeAttribute('aria-describedby');}
  if(error.textContent!==message)error.textContent=message;
  error.hidden=!message;
}
function pointsError() {
  if(!paymentUI().pointsDraft)return FIELD_ERRORS.required;
  return Number(paymentUI().pointsDraft)>383?'Не более 383 баллов':'';
}
function paymentTabLabel(first, second) {
  return mobilePayment() ? `<span>${first}<br>${second}</span>` : `${first} ${second}`;
}
function rewardsPanel(t) {
  if(t.points || t.promoDiscount){
    const promo=!!t.promoDiscount, amount=promo?t.promoDiscount:t.points;
    return `<section class="payment-panel points-used"><div class="points-check">${img('payment-points-used','imgCheckMark')}</div><h3>${promo?'Промокод активирован':'Баллы использованы'}</h3><p>Вы сэкономили ${money(amount)}<br>${money(t.subtotal)} → ${money(t.total)}</p><button type="button" class="button secondary" data-action="${promo?'remove-promo':'remove-points'}">Не использовать ${promo?'промокод':'баллы'}</button></section>`;
  }
  const promo=paymentUI().rewardsTab==='promo';
  const content=promo ? `<p>После активации стоимость заказа будет уменьшена на номинальную стоимость промокода или сертификата. К одному заказу можно применить только один сертификат или промокод.</p>${rewardForm('promo','Промокод или сертификат',paymentUI().promoDraft,'Активировать')}` : `<p>Укажите, сколько баллов хотите списать — стоимость заказа уменьшится на эту сумму. Баллы начисляются за каждое завершённое бронирование и активируются в первый день поездки.</p><p><strong>У вас 383 балла. 1 балл = 1 ₽</strong></p>${rewardForm('points','Сколько баллов потратить?',paymentUI().pointsDraft,'Потратить')}`;
  return `<section class="payment-panel points-panel"><h3>Промокод, сертификат или баллы</h3><div class="tabs" role="tablist" aria-label="Скидка к заказу">${[['points',paymentTabLabel('Баллы','Level.Travel'),promo?'imgCashback1':'imgCashback'],['promo',paymentTabLabel('Промокод','или сертификат'),promo?'imgGift1':'imgGift']].map(([id,label,asset])=>`<button type="button" id="rewards-tab-${id}" class="tab ${paymentUI().rewardsTab===id?'selected':''}" role="tab" aria-selected="${paymentUI().rewardsTab===id}" aria-controls="rewards-panel" tabindex="${paymentUI().rewardsTab===id?0:-1}" data-action="rewards-tab" data-rewards-tab="${id}" data-focus="rewards-${id}">${mobilePayment()&&!promo ? mobileIcon(id==='points'?'points-active':'promo-inactive','tab-icon') : img('promo',asset,'tab-icon')}${label}</button>`).join('')}</div><div class="rewards-content" role="tabpanel" id="rewards-panel" aria-labelledby="rewards-tab-${paymentUI().rewardsTab}">${content}</div></section>`;
}
function afterPaymentPanel() {
  const open=paymentUI().afterPaymentOpen;
  const details=[
    ['imgImage1','after-check','После оплаты','После оплаты отправляем заказ туроператору, чтобы проверить наличие мест в отеле и билетов на рейс. Если всё в порядке, переводим ему деньги, а вам сообщаем о подтверждении и высылаем чек. Если мест нет, предложим альтернативу или сразу вернем всю сумму.'],
    ['imgImage2','after-documents','Документы','Все документы (ваучер на проживание, билеты и страховка) появятся в личном кабинете за пару дней до вылета — возможно, немного раньше. Мы также отправим их на вашу почту. Если что-то изменится, документы автоматически обновятся.'],
    ['imgImage3','after-support','Поддержка','Level.Travel на связи 24/7. Если возникнут вопросы или понадобится помощь — пишите нам в мессенджерах в любое время. Перед путешествием напомним о рейсе, а в конце отпуска подскажем, когда пора собираться домой.'],
  ];
  return `<section class="after-payment-panel"><button type="button" class="after-payment" data-action="after-payment" data-focus="after-payment" aria-expanded="${open}" aria-controls="after-payment-content"><span class="after-payment-icon">${img('after-payment','imgImage','after-payment-image')}</span><strong>Что будет после оплаты?</strong>${img('after-payment',open?'imgChevron1':'imgChevron','chevron')}</button><div id="after-payment-content" class="after-payment-content" ${open?'':'hidden'}>${details.map(([asset,cls,title,description])=>`<div class="after-payment-detail"><span class="after-detail-icon ${cls}">${img('after-payment',asset)}</span><div class="after-detail-copy"><h3>${title}</h3><p>${description}</p></div></div>`).join('')}</div></section>`;
}
function paymentMethodRow(id,label,logo,selected,finance=false) {
  const action=finance?'finance-method':'payment-method';
  const focus=finance?'finance-method-':'method-';
  return `<div class="method-row"><button type="button" class="method-select" data-action="${action}" data-method="${id}" data-focus="${focus}${id}" role="radio" aria-checked="${selected}" tabindex="${selected?0:-1}"><span class="payment-logo">${logo}</span><strong>${label}</strong><span class="method-radio ${selected?'checked':''}" aria-hidden="true"></span></button><button type="button" class="question-button" aria-label="${finance?'О варианте: ':'О способе оплаты '}${label}" data-action="${finance?'finance-info':'payment-info'}" data-method="${id}" data-focus="${finance?'finance-info-':'payment-info-'}${id}">${img(finance?'financing-0':'payment-methods','imgQuestion')}</button></div>`;
}
function financingMethods() {
  const finance = paymentData().finance;
  return FINANCE_METHODS.map(([id,label])=>`<div class="payment-method finance-method">${paymentMethodRow(id,label,financeIcon(id,img),finance.method===id,true)}${finance.method===id?`<div class="finance-extra">${financeDetails(id,finance,checkoutTotals().total,img,money,mobilePayment())}</div>`:''}</div>`).join('');
}
function paymentPage() {
  const t=checkoutTotals();
  const { paymentTab, paymentMethod } = paymentUI();
  const points=rewardsPanel(t);
  const methods = [
    ['sbp','СБП','payment-methods','imgSbp1','pay-logo'],['card','Картой','pay-card','imgPaymentType','pay-logo'],['ruble','Цифровым рублём','pay-ruble','imgDigitalRuble','pay-logo'],['tbank','T-Pay','pay-tbank','imgTBank','pay-logo wide'],['alfa','AlfaPay','pay-alfa','imgGroup','pay-logo alfa-main'],['yandex','Картой любого банка с Яндекс Пэй','pay-yandex','imgYandex','pay-logo wide'],['sber','SberPay','pay-sber','imgFrame','pay-logo wide'],
  ];
  const paymentMethods=methods.map(([id,label,context,asset,cls])=>`<div class="payment-method">${paymentMethodRow(id,label,img(context,asset,cls)+(id==='alfa'?img('pay-alfa','imgGroup1','alfa-overlay'):''),paymentMethod===id)}${id==='card'&&paymentMethod==='card'?`<div class="bank-card-form"><div class="bank-card-intro"><div><strong>Демонстрационная оплата</strong><p class="muted">Используйте тестовые реквизиты. Деньги не списываются</p></div>${img('payment-methods','imgGroup2','card-brands')}</div>${cardField('number','Номер карты',23)}<div class="card-input-row">${cardField('expiry','Срок до',5)}${cardField('code','CVC / CVV',3)}</div></div>`:''}</div>`).join('');
  return `<div class="checkout-layout payment-layout"><div class="main-column">${points}${afterPaymentPanel()}<section class="payment-panel payment-methods"><h3>Способ оплаты</h3><div class="tabs" role="tablist" aria-label="Вариант оплаты"><button type="button" class="tab ${paymentTab==='now'?'selected':''}" role="tab" aria-selected="${paymentTab==='now'}" data-action="payment-tab" data-tab="now" data-focus="payment-tab-now">${mobilePayment() ? mobileIcon(paymentTab==='now'?'pay-now-active':'pay-now-inactive','tab-icon') : img(paymentTab==='now'?'payment-methods':'financing-0',paymentTab==='now'?'imgPaymentType1':'imgPaymentType2','tab-icon')}${paymentTabLabel('Оплата','сейчас')}</button><button type="button" class="tab ${paymentTab==='installments'?'selected':''}" role="tab" aria-selected="${paymentTab==='installments'}" data-action="payment-tab" data-tab="installments" data-focus="payment-tab-installments">${mobilePayment() ? mobileIcon(paymentTab==='installments'?'pay-credit-active':'pay-credit-inactive','tab-icon') : img(paymentTab==='installments'?'financing-0':'payment-methods',paymentTab==='installments'?'imgPaymentType3':'imgPaymentType2','tab-icon')}${paymentTabLabel('Рассрочка','или кредит')}</button></div><div class="method-list ${paymentTab==='installments'?'finance-methods':''}" role="radiogroup" aria-label="Способ оплаты">${paymentTab==='installments'?financingMethods():paymentMethods}</div></section><button type="button" class="button primary" data-action="pay">Оплатить ${money(t.total)}</button><p class="payment-agreement">Нажимая кнопку «Оплатить» я подтверждаю, что принимаю условия ${['договора оферты тура','договора оферты дополнительных услуг','пользовательского соглашения'].map(l=>`<a href="#" class="text-link inline" data-excluded="legal-document">${l}</a>`).reduce((text,part,i)=>text+(i?(i===2?' и ':', '):'')+part,'')}, ознакомлен с <a href="#" class="text-link inline" data-excluded="legal-document">правилами изменения и отмены бронирования</a>, понимаю условия чартерных перевозок и что время и/или аэропорт вылета могут быть изменены, осведомлён о правилах въезда и поведения в стране отдыха, проинформирован о документах и требованиях, предъявляемых к документам, необходимым для потребления услуг, в том числе, необходимых для въезда в страну временного пребывания, проинформирован о традициях и возможных опасностях и даю согласие на обработку моих персональных данных и их передачу</p></div>${mobilePayment() ? '' : `<aside id="order-sidebar" class="order-sidebar">${cart.isPayment() ? cart.orderSummary() + timer() : summary()}</aside>`}</div>`;
}
function modalLeg(f,back) {
  const ctx = back?'modal-return':'modal-outbound', e=state.flightExtras[f.id];
  const airline=back?f.back:f.outbound, hand=back?f.handBack:f.handOut;
  const direction = back ? 'baggageBack' : 'baggageOut';
  const baggageWeight = baggageAllowances(f, e)[Number(back)];
  const canAddBaggage = baggageOptions(f).some(({key}) => key === direction);
  const startTime=back?f.backTime:f.outTime, finishTime=back?f.backArrival:f.outArrival;
  const date=back?'20 ноя, пт':'13 ноя, пт';
  const connection=back&&f.transfer;
  const routeSegment=(start,end,origin,originAirport,destination,destinationAirport,duration,segmentDate=date)=>`<div class="modal-route"><div class="route-track">${img(ctx,'imgFrame')}</div><div class="route-stops"><div><strong>${start}</strong><strong>${origin}</strong><span>${segmentDate}</span><span>${originAirport}</span></div><p class="muted">${duration} в полете</p><div><strong>${end}</strong><strong>${destination}</strong><span>${back&&arrivesNextDay(f)?'21 ноя, сб':segmentDate}</span><span>${destinationAirport}</span></div></div></div>`;
  const stopover = connection ? returnStopover(f) : null;
  const { city: stopCity, name: stopAirport } = STOPOVER_AIRPORT;
  return `<section class="panel modal-flight-leg"><div><h2>Перелёт ${back?'обратно':'туда'}</h2><p class="muted">${connection?'1 пересадка':'Прямой'} · ${back ? f.backDuration : f.outDuration || '5 ч 10 м'} в пути</p></div>${connection?routeSegment(startTime,clockText(stopover.arrival),'Анталья','Анталья, AYT',stopCity,stopAirport,shortDuration(stopover.firstLegMinutes))+`<div class="modal-connection">${img(ctx,'imgFrame1','icon')}<strong>Пересадка, ${f.transfer}</strong></div>`+routeSegment(clockText(stopover.departure),finishTime,stopCity,stopAirport,'Москва',f.backAirport,shortDuration(stopover.lastLegMinutes)):routeSegment(startTime,finishTime,back?'Анталья':'Москва',back?'Анталья, AYT':f.outAirport,back?'Москва':'Анталья',back?f.backAirport:'Анталья, AYT',back ? f.backDuration : f.outDuration || '5 ч 10 м')}
  <div class="modal-flight-features"><div>${airlineImage(airline,'icon')}<strong>${airline==='S7'?'S7 Airlines':airline}</strong></div><div>${img(ctx,'imgPlane','icon')}<strong>${flightLabel(f, back)}</strong></div><div>${img(ctx,back?'imgFrame2':'imgFrame1','icon')}<strong>Класс: Эконом</strong></div><div>${img(ctx,'imgCabin','icon')}<div><strong>Ручная кладь${hand?' '+hand:''}</strong><p class="muted">1 место${hand?' до '+hand+'/чел.':'/чел.'}${!back&&hand?' не более 55x40x23 см':''}</p></div></div><div class="${baggageWeight?'':'pale'}">${img(ctx,baggageWeight?'imgLuggage1':'imgLuggage','icon')}<strong>${baggageText(baggageWeight)}</strong></div></div>${!canAddBaggage ? '' : `<div class="modal-baggage">${img(ctx,'imgLuggage1','icon')}<strong>Добавить багаж</strong><strong class="push-right">+ ${money(BAGGAGE_PRICE)}</strong>${switchButton(e[direction],'modal-baggage','Багаж '+(back?'обратно':'туда'),`data-id="${f.id}" data-direction="${direction}"`)}</div>`}</section>`;
}
function modal() {
  if (!ui.modal) return '';
  if (ui.modal === 'tour-preview') {
    if (!mobileViewport.matches) {
      return `<dialog class="payment-info-modal desktop-tour-details" aria-labelledby="tour-modal-title"><div class="modal-pane"><h2 id="tour-modal-title">Детали заказа</h2>${mobileClose('Закрыть детали заказа')}${mobileOrderSummary(cheapestFlight())}</div></dialog>`;
    }
    const checkout = mobileOrderStep();
    const stage = cart.isBooking() ? 'booking' : cart.isServices() ? 'services' : cart.isPayment() ? 'payment' : ROUTES[ui.step];
    const orderClass = checkout ? ` mobile-checkout-order mobile-${stage}-order` : '';
    const summary = cart.isPage() ? cart.orderSummary() : checkout ? mobileCheckoutSummary() : mobileOrderSummary();
    return `<dialog class="mobile-dialog mobile-order-dialog${orderClass}" aria-labelledby="tour-modal-title"><div class="modal-pane"><header class="mobile-dialog-header"><h2 id="tour-modal-title">Детали заказа${checkout && (!cart.isPage() || cart.isPayment()) ? ' № 368175269' : ''}</h2>${mobileClose('Закрыть детали заказа')}</header><div class="mobile-order-content">${summary}</div></div></dialog>`;
  }
  if(ui.modal==='flight-info')return `<dialog class="payment-info-modal" aria-labelledby="flight-info-title"><div class="modal-pane"><button type="button" class="modal-close" data-action="close-modal" aria-label="Закрыть информацию о рейсах">${img('sbp-tooltip','imgXMark')}</button><h2 id="flight-info-title">Что такое регулярные, чартертные и&nbsp;блочные&nbsp;рейсы?</h2><div><p>В регулярных рейсах фиксированное расписание. Аэропорт и время вылета меняется в&nbsp;5%&nbsp;случаев.</p><p>Чартерные и блочных рейсы — нерегулярные перелеты, организованные туроператором. Время вылета меняется в&nbsp;40%&nbsp;случаев. Также может измениться номер рейса и аэропорт вылета</p></div></div></dialog>`;
  const info=ui.modal?.startsWith('payment-info-')?PAYMENT_INFO[ui.modal.slice(13)]:ui.modal?.startsWith('finance-info-')?FINANCE_INFO[ui.modal.slice(13)]:null;
  if(info) {
    const sheet = mobilePayment();
    const close = `<button type="button" class="modal-close" data-action="close-modal" aria-label="Закрыть информацию о способе оплаты">${img('sbp-tooltip','imgXMark')}</button>`;
    return `<dialog class="payment-info-modal${sheet ? ' mobile-dialog mobile-bottom-sheet mobile-info-sheet' : ''}" aria-labelledby="payment-info-title"><div class="modal-pane">${sheet ? mobileSheetHandle : close}<h2 id="payment-info-title"${sheet ? ' tabindex="-1" autofocus' : ''}>${esc(info.title)}</h2><p>${esc(info.text)}</p></div></dialog>`;
  }
  const f=FLIGHTS.find(f=>f.id===ui.modal), e=state.flightExtras[f.id];
  const mobile = mobileFlights();
  const title = mobile
    ? `<header class="mobile-dialog-header"><h2 id="tour-modal-title">Детали заказа № 368175269</h2>${mobileClose('Закрыть детали заказа')}</header>`
    : `<header class="tour-modal-header"><h2 id="tour-modal-title">Детали заказа № 368175269</h2><button type="button" class="modal-close" data-action="close-modal" aria-label="Закрыть детали заказа">${img('modal-sticky-header','imgXMark')}</button></header>`;
  return `<dialog class="tour-modal${mobile ? ' mobile-dialog mobile-order-dialog' : ''}" aria-labelledby="tour-modal-title"><div class="modal-pane">${title}<div class="modal-layout"><div class="main-column">${modalLeg(f,false)}${modalLeg(f,true)}<section class="panel modal-transfer"><h2>Трансфер</h2><div>${img('modal-transfer',f.includedPrivateTransfer || e.privateTransfer ? 'imgPrivateTransfer' : 'imgTransfer','icon')}<div><strong>${f.includedPrivateTransfer ? 'Индивидуальный трансфер включен' : e.privateTransfer ? 'Индивидуальный трансфер добавлен' : 'Групповой трансфер включен'}</strong><p class="muted">Аэропорт – отель – аэропорт. От аэропорта до отеля около 1 ч 23 мин</p></div></div>${f.includedPrivateTransfer ? '' : `<div class="private-transfer-choice">${img('modal-transfer','imgPrivateTransfer','icon')}<div><strong>Добавить индивидуальный трансфер</strong><p class="muted">Быстрее, комфортнее и безопаснее группового. Идеально для поездки с ребенком</p></div><strong>+ ${money(quotedTransfer(f))}</strong>${switchButton(e.privateTransfer,'flight-transfer','Индивидуальный трансфер в деталях',`data-id="${f.id}"`)}</div>`}</section></div><aside class="order-sidebar">${mobile ? mobileOrderSummary(f) + `<button type="button" class="button primary next-button" data-action="choose-flight" data-id="${f.id}">Начать бронирование</button>` : summary({modalFlight:f})}</aside></div></div></dialog>`;
}
function successPage(total = state.paymentResult.total, { cartOrder = false, tourCount = 1 } = {}) {
  const mobile = mobilePayment();
  const description = 'Мы начали бронировать ваш тур. Обычно информация о подтверждении поступает в течение 2 часов после оплаты. В редких случаях ожидание может занять до 72 часов . Сообщим о подтверждении бронирования по смс и e-mail . Готовые документы отправим на ваш e-mail. Также они будут доступны в личном кабинете';
  const labels = cartOrder ? cartStepLabels : STEPS;
  const steps = labels.map((label, index) => {
    const mark = img('payment-success', !mobile && index === labels.length - 1 ? 'imgCheckMark1' : 'imgCheckMark', 'done-mark');
    return cartOrder
      ? `<span class="step done">${mark}${label}</span>`
      : `<button type="button" class="step done" data-action="step" data-step="${index}">${mark}${label}</button>`;
  }).join(stepDivider);
  const copy = tourCount > 1 ? description.replace('ваш тур', 'ваши туры') : description;
  return `<main class="success-page"><nav class="steps" aria-label="Этапы бронирования">${steps}</nav><div class="success-copy"><div class="success-check">${img('payment-success','imgImage')}</div><h1 tabindex="-1">Заказ на сумму${mobile?'<br>':' '}${money(total)} оплачен!</h1><p>${mobile||cartOrder ? copy.replaceAll(' .','.') : copy}</p></div>${cartOrder ? '' : '<button type="button" class="button primary" data-excluded="order-page">Перейти к заказу</button>'}</main>`;
}
function render() {
  const focused=document.activeElement?.dataset.focus;
  document.body.classList.toggle('cart-screen',cart.isPage());
  document.body.classList.toggle('cart-booking-screen',cart.isBooking() || cart.isServices() || cart.isPayment() || cart.isSuccess());
  if (cart.isPage()) {
    document.body.classList.remove('mobile-flight-screen','mobile-booking-screen','mobile-services-screen','mobile-payment-screen','mobile-order-screen','modal-open');
    const previousSteps = app.querySelector('.cart-steps');
    const previousActive = previousSteps?.querySelector('[aria-current="step"]')?.textContent;
    const previousWidth = previousSteps?.clientWidth;
    const previousScroll = previousSteps?.scrollLeft;
    const presetScroll = [...app.querySelectorAll('.tourist-presets')].map(list => list.scrollLeft);
    document.body.classList.toggle('mobile-booking-screen',mobileBooking());
    document.body.classList.toggle('mobile-services-screen',mobileServices());
    document.body.classList.toggle('mobile-payment-screen',mobilePayment());
    document.body.classList.toggle('mobile-order-screen',mobileOrderStep());
    app.innerHTML = cart.page(header(), mobileViewport.matches) + ((cart.isPayment() || mobileBooking() || mobileServices()) ? modal() : '');
    if (mobileViewport.matches) {
      const strip = app.querySelector('.cart-steps');
      const active = strip?.querySelector('[aria-current="step"]');
      if (active) {
        const button = active.getBoundingClientRect();
        const stripLeft = strip.getBoundingClientRect().left;
        strip.scrollLeft = previousActive === active.textContent && previousWidth === strip.clientWidth
          ? previousScroll
          : button.left - stripLeft + (button.width - strip.clientWidth) / 2;
      }
    }
    if (cart.isSuccess() && mobilePayment()) {
      const nav = app.querySelector('.success-page .steps');
      nav.scrollLeft = nav.scrollWidth;
    }
    const dialog = app.querySelector('dialog');
    if (dialog) {
      document.body.classList.add('modal-open');
      dialog.showModal();
    }
    if (cart.isBooking()) {
      app.querySelectorAll('.tourist-presets').forEach((list, index) => { list.scrollLeft = presetScroll[index] ?? 0; });
    }
    if(focused) (dialog ?? app).querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
    return;
  }
  const booking = mobileBooking(), checkout = mobileOrderStep(), mobile = mobileFlights() || checkout;
  document.body.classList.toggle('mobile-flight-screen',mobileFlights());
  document.body.classList.toggle('mobile-booking-screen',booking);
  document.body.classList.toggle('mobile-services-screen',mobileServices());
  document.body.classList.toggle('mobile-payment-screen',mobilePayment());
  document.body.classList.toggle('mobile-order-screen',checkout);
  if(ui.success){
    document.title='Заказ оплачен — Level.Travel';app.innerHTML=`<div class="fixed-page">${header()}${successPage()}</div>`;document.body.classList.remove('modal-open');
    if(mobilePayment())app.querySelector('.steps').scrollLeft=app.querySelector('.steps').scrollWidth;
    return;
  }
  const modalScroll=document.querySelector('.tour-modal,.mobile-order-dialog')?.scrollTop || 0;
  const filterScroll=app.querySelector('.mobile-filters-full')?.scrollTop || 0;
  const strips=mobile ? [...app.querySelectorAll('.steps,.mobile-filter-chips')].map(el=>el.scrollLeft) : [];
  const newCheckoutStep=checkout && (!app.querySelector('.mobile-remaining-steps') || app.querySelector('.steps [aria-current="step"]')?.dataset.step !== String(ui.step));
  const presets=booking ? [...app.querySelectorAll('.tourist-presets')].map(el=>el.scrollLeft) : [];
  const stageScroll=mobilePayment() ? app.querySelector('.stage-plans')?.scrollLeft : undefined;
  const headings=[['Выберите перелёт','И начните бронирование тура онлайн'],['Бронирование','Заполните данные покупателя и туристов'],['Полезные услуги','Сделайте свой отдых более комфортным'],['Оплата','Осталось всё проверить и оплатить онлайн картой или в рассрочку']];
  document.title=STEPS[ui.step]+' — Level.Travel';
  const [title,subtitle]=headings[ui.step];
  app.innerHTML=`<div class="fixed-page">${header()}<main class="${ui.step===0?'flights-page':'checkout-page'}">${mobile ? tourPreview(true) : ''}${steps()}<div class="page-heading"><h1 tabindex="-1">${title}</h1><p>${subtitle}</p></div>${[flightsPage,bookingPage,servicesPage,paymentPage][ui.step]()}</main></div>${ui.mobileFilters ? mobileFilterDialog() : ''}${modal()}`;
  document.body.classList.toggle('modal-open',!!ui.modal || !!ui.mobileFilters);
  const dialogs = [...app.querySelectorAll('dialog')];
  dialogs.forEach(dialog=>dialog.showModal());
  const focusScope = dialogs.at(-1) ?? app;
  if(focused) focusScope.querySelector(`[data-focus="${CSS.escape(focused)}"]`)?.focus({preventScroll:true});
  const filterDialog = app.querySelector('.mobile-filters-full');
  if(filterDialog) filterDialog.scrollTop=filterScroll;
  if(mobile) app.querySelectorAll('.steps,.mobile-filter-chips').forEach((el,i)=>{el.scrollLeft=strips[i] || 0;});
  if(newCheckoutStep) {
    const nav = app.querySelector('.checkout-page > .steps');
    nav.scrollLeft = mobilePayment() ? nav.scrollWidth : nav.querySelector('.mobile-remaining-steps').offsetLeft - nav.firstElementChild.offsetLeft;
  }
  if(booking) app.querySelectorAll('.tourist-presets').forEach((el,i)=>{el.scrollLeft=presets[i] || 0;});
  const stagePlans = mobilePayment() && app.querySelector('.stage-plans');
  if(stagePlans) {
    const selected = stagePlans.querySelector('.selected') ?? stagePlans.firstElementChild;
    stagePlans.scrollLeft = stageScroll ?? selected.offsetLeft - stagePlans.firstElementChild.offsetLeft;
  }
  const mobileOrder = app.querySelector('.mobile-order-dialog:not(.tour-modal)');
  if(mobileOrder) mobileOrder.scrollTop=modalScroll;
  const tourDialog=document.querySelector('.tour-modal');if(tourDialog){
    const updateHeader=()=>tourDialog.classList.toggle('is-scrolled',tourDialog.scrollTop>0);
    tourDialog.addEventListener('scroll',updateHeader,{passive:true});tourDialog.scrollTop=modalScroll;updateHeader();
  }
}
function updateSidebar() { const aside=document.querySelector('#order-sidebar'); if(aside) aside.innerHTML=summary(); }
function setPath(path,value) { const keys=path.split('.');const last=keys.pop();const object=keys.reduce((o,k)=>o[k],bookingData());object[last]=value; }
function chooseFlight(id) {
  const changed=state.selected!==id;
  state.selected=id;
  state.services.transfer=state.flightExtras[id].privateTransfer;
  if(changed&&state.services.transfer){state.services.toHotel=CHEAPEST_VEHICLE_INDEX;state.services.toAirport=CHEAPEST_VEHICLE_INDEX;}
  state.visited=Math.max(state.visited,1);save();navigate(1);
}
function closeModal(){ui.modal=null;render();if(modalTrigger)document.querySelector(`[data-focus="${CSS.escape(modalTrigger)}"]`)?.focus({preventScroll:true});}
function closeMobileFilters(apply = false) {
  const { kind, draft } = ui.mobileFilters;
  if (apply) {
    state.filters = draft;
    save();
  }
  ui.mobileFilters = null;
  render();
  app.querySelector(`[data-focus="mobile-filter-${kind}"]`)?.focus({preventScroll:true});
}
function dismissDialog(dialog) {
  if(dialog.matches('.lodging-info-modal'))dialog.close();
  else if(dialog.matches('.mobile-filters-full,.mobile-filter-sheet'))closeMobileFilters();
  else closeModal();
}
function bookingValid() {
  const feedback = bookingFeedback();
  feedback.errors = bookingErrors(bookingData());
  feedback.invalid = new Set(Object.keys(feedback.errors));
  if(feedback.invalid.size){render();document.querySelector('input[aria-invalid="true"],.gender-field.invalid input')?.focus();return false;}
  return true;
}
function formatMobileDate(input, inputType) {
  const raw = input.value;
  let digits = raw.replace(/\D/g,'').slice(0,8);
  let beforeCaret = raw.slice(0,input.selectionStart).replace(/\D/g,'').length;
  const previous = input.dataset.field.split('.').reduce((value,key)=>value[key],bookingData());
  if(inputType==='deleteContentBackward' && raw.length < previous.length && digits===previous.replace(/\D/g,'') && beforeCaret>0) {
    digits = digits.slice(0,beforeCaret-1)+digits.slice(beforeCaret);
    beforeCaret--;
  }
  const formatted = [digits.slice(0,2),digits.slice(2,4),digits.slice(4)].filter(Boolean).join('.');
  if(formatted===raw)return;
  let caret = 0, seen = 0;
  while(caret<formatted.length && seen<beforeCaret) {
    if(formatted[caret]!=='.') seen++;
    caret++;
  }
  input.value=formatted;
  input.setSelectionRange(caret,caret);
}
app.addEventListener('focusin',event=>showPresetNotice(event.target));
app.addEventListener('focusout',event=>{
  if(event.target.matches('.preset-wrap[tabindex]'))hidePresetNotices();
});
app.addEventListener('pointerover',event=>{
  if(event.pointerType==='mouse')showPresetNotice(event.target);
});
app.addEventListener('pointerout',event=>{
  const preset=event.target.closest('.preset-wrap[tabindex]');
  if(event.pointerType==='mouse' && preset && !preset.contains(event.relatedTarget) && !preset.matches(':focus'))hidePresetNotices();
});
app.addEventListener('scroll',event=>{
  if(event.target.matches('.tourist-presets'))hidePresetNotices();
},true);
app.addEventListener('click',event=>{
  const cartTourTab = event.target.closest('[data-cart-tour-tab]');
  if (cartTourTab) { selectCartTourTab(cartTourTab); return; }
  if(event.target.closest('.preset-wrap[tabindex]'))showPresetNotice(event.target);
  else hidePresetNotices();
  if(event.target.closest('[data-excluded]')){event.preventDefault();return;}
  if(ui.countryMenu!==null&&!event.target.closest('.country-selector'))closeCountry();
  if(ui.jointCountOpen&&!event.target.closest('.joint-count-selector'))closeJointCount();
  if(event.target.matches('dialog')){
    if(event.target.matches('.mobile-info-sheet'))return;
    const r=event.target.querySelector('.modal-pane').getBoundingClientRect();
    if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismissDialog(event.target);
    return;
  }
  const control=event.target.closest('[data-action],[data-pending]');if(!control||control.disabled)return;
  if(control.dataset.pending){event.preventDefault();window.dispatchEvent(new CustomEvent('prototype:design-needed',{detail:control.dataset.pending}));return;}
  const action=control.dataset.action,id=control.dataset.id;
  if (action === 'save-search') {
    state.searchSaved = !state.searchSaved;
    control.dataset.saved = String(state.searchSaved);
    control.setAttribute('aria-label', state.searchSaved ? 'Убрать из избранного' : 'Сохранить поиск');
    if (state.searchSaved && control.matches(':hover')) {
      control.classList.add('just-saved');
      control.addEventListener('pointerleave', () => control.classList.remove('just-saved'), { once: true });
    }
    save();
    return;
  }
  if (action === 'open-mobile-filters') {
    ui.mobileFilters = { kind: control.dataset.filterKey, draft: structuredClone(state.filters), open: {} };
    render();
    return;
  }
  if (action === 'clear-quick-filter') {
    const key = control.dataset.filterKey;
    state.filters[key] = freshState().filters[key];
    save();
    render();
    app.querySelector(`[data-focus="mobile-filter-${key}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === 'close-mobile-filters' || action === 'apply-mobile-filters') {
    closeMobileFilters(action === 'apply-mobile-filters');
    return;
  }
  if (action === 'reset-mobile-filters') {
    ui.mobileFilters.draft = freshState().filters;
    render();
    return;
  }
  if (action === 'reset-filter-section') {
    const key = control.dataset.filterKey;
    activeFilters()[key] = structuredClone(defaultFlightFilters[key]);
    if (!ui.mobileFilters) save();
    render();
    const scope = app.querySelector('dialog[open]') || app;
    const next = scope.querySelector(`[data-focus="filter-heading-${key}"]`) || scope.querySelector(`[data-filter="${key}"]:checked, [data-filter="${key}"]`);
    next?.focus({preventScroll:true});
    return;
  }
  if(action==='filter-toggle'){
    const key=control.dataset.filterKey;
    if(ui.mobileFilters) ui.mobileFilters.open[key]=ui.mobileFilters.open[key]===false;
    else {ui.openFilters[key]=!ui.openFilters[key];state.openFilters=ui.openFilters;save();}
    render();return;
  }
  if(action==='reset-filters'){state.filters=freshState().filters;save();render();app.querySelector('main h1')?.focus({preventScroll:true});return;}
  if(action==='joint-count-toggle'){
    if(ui.jointCountOpen){closeJointCount(true);return;}
    ui.jointCountOpen=true;render();focusJointCount(JOINT_COUNTS.indexOf(state.services.jointCount));return;
  }
  if(action==='joint-count-select'){
    const count=Number(control.dataset.count);
    if(!JOINT_COUNTS.includes(count))return;
    state.services.jointCount=count;ui.jointCountOpen=false;save();render();app.querySelector('[data-focus="joint-count"]')?.focus({preventScroll:true});return;
  }
  if(action==='country-toggle'){
    const index=Number(control.dataset.tourist);
    if(ui.countryMenu===index){closeCountry(true);return;}
    ui.countryMenu=index;countryTypeahead='';countryTypedAt=0;render();focusCountry(Math.max(0,COUNTRIES.indexOf(bookingData().tourists[index].citizenship)));return;
  }
  if(action==='country-select'){
    const index=Number(control.dataset.tourist);bookingData().tourists[index].citizenship=COUNTRIES[Number(control.dataset.country)];ui.countryMenu=null;updateDocumentFeedback();saveBooking();render();app.querySelector(`[data-focus="country-${index}"]`)?.focus({preventScroll:true});return;
  }
  if(action==='step'){event.preventDefault();const next=Number(control.dataset.step);if(ui.step===1&&next>1&&!bookingValid())return;navigate(next);return;}
  if(action==='details'){modalTrigger=control.dataset.focus;ui.modal=id;render();return;}
  if(action==='tour-preview-details'){modalTrigger=control.dataset.focus;ui.modal='tour-preview';render();return;}
  if(action==='flight-info'){modalTrigger=control.dataset.focus;ui.modal='flight-info';render();return;}
  if(action==='payment-info'){modalTrigger=control.dataset.focus;ui.modal='payment-info-'+control.dataset.method;render();return;}
  if(action==='finance-info'){
    if(!FINANCE_INFO[control.dataset.method]){window.dispatchEvent(new CustomEvent('prototype:design-needed',{detail:'Информация о рассрочке: '+control.dataset.method}));return;}
    modalTrigger=control.dataset.focus;ui.modal='finance-info-'+control.dataset.method;render();return;
  }
  if(action==='close-modal'){closeModal();return;}
  if(action==='choose-flight'){chooseFlight(id);return;}
  if(action==='dismiss-banner'){ui.banner=false;render();return;}
  if(action==='flight-transfer'){
    const e=state.flightExtras[id];e.privateTransfer=!e.privateTransfer;
    if(state.selected===id){state.services.transfer=e.privateTransfer;if(e.privateTransfer){state.services.toHotel=CHEAPEST_VEHICLE_INDEX;state.services.toAirport=CHEAPEST_VEHICLE_INDEX;}}
  } else if(action==='flight-baggage'){
    const extras = state.flightExtras[id];
    const options = baggageOptions(FLIGHTS.find(f => f.id === id));
    const next = options.some(({key}) => !extras[key]);
    for (const {key} of options) extras[key] = next;
  } else if(action==='modal-baggage'){
    const e=state.flightExtras[id];e[control.dataset.direction]=!e[control.dataset.direction];
  } else if(action==='clear-form'){
    const section=control.dataset.section;
    const data = bookingData();
    const feedback = bookingFeedback();
    if(section==='buyer')data.buyer=freshState().buyer;
    else data.tourists[Number(section.split('.')[1])]=freshState().tourists[0];
    for(const path of feedback.invalid)if(path.startsWith(section+'.')){
      feedback.invalid.delete(path);delete feedback.errors[path];
    }
    ui.countryMenu=null;
    updateDocumentFeedback();
  } else if(action==='preset'){
    const t=Number(control.dataset.tourist),p=PRESETS[Number(control.dataset.preset)];if(presetOwner(bookingData(),t,p)!==-1)return;const {label,...values}=p;bookingData().tourists[t]={...values};
    const feedback = bookingFeedback();
    for(const path of feedback.invalid)if(path.startsWith('tourists.'+t+'.')){feedback.invalid.delete(path);delete feedback.errors[path];}
    updateDocumentFeedback();
  } else if(action==='tour-more'){
    ui.sections[ui.step+'-tour-more']=!sectionOpen('tour-more');state.summarySections={...ui.sections};
  } else if(action==='accordion'){
    const key=ui.step+'-'+control.dataset.section;ui.sections[key]=control.getAttribute('aria-expanded')!=='true';state.summarySections={...ui.sections};
  } else if(action==='service-toggle'){
    const key=control.dataset.service;
    const services=activeServices(control);
    services[key]=!services[key];
    if(key==='transfer' && !cart.isServices()) state.flightExtras[state.selected].privateTransfer=transferSelected(services);
    saveServices();render();return;
  } else if(action==='expand-transfer'){
    ui.transferExpanded[transferKey(control.dataset.direction, serviceTourNumber(control))]=true;
  } else if(action==='services-next'){
    state.visited=3;save();navigate(3);return;
  } else if(action==='remove-points'){
    paymentData().points=0;paymentUI().pointsDraft='';paymentData().pointsDraft='';paymentUI().rewardsErrors.points='';
  } else if(action==='after-payment'){
    paymentUI().afterPaymentOpen=!paymentUI().afterPaymentOpen;
  } else if(action==='remove-promo'){
    paymentData().promoCode='';paymentUI().rewardsErrors.promo='';
  } else if(action==='rewards-tab'){
    paymentUI().rewardsTab=control.dataset.rewardsTab;paymentData().rewardsTab=paymentUI().rewardsTab;
  } else if(action==='payment-tab'){
    paymentUI().paymentTab=control.dataset.tab;paymentData().paymentTab=paymentUI().paymentTab;
  } else if(action==='finance-method'){
    paymentData().finance.method=control.dataset.method;
  } else if(action==='finance-term'){
    paymentData().finance[control.dataset.termGroup]=Number(control.dataset.term);
  } else if(action==='payment-method'){
    paymentUI().paymentMethod=control.dataset.method;paymentData().paymentMethod=paymentUI().paymentMethod;
  } else if(action==='pay'){
    if (cart.isPayment()) {
      cartPaymentUI = undefined;
      cart.completePayment();
      return;
    }
    state.paymentResult={total:totals(state).total,paidAt:Date.now()};ui.success=true;ui.modal=null;save();history.pushState({step:'success'},'','?step=success');render();window.scrollTo(0,0);app.querySelector('h1')?.focus({preventScroll:true});return;
  } else return;
  if(action==='preset'||action==='clear-form') {
    saveBooking();
    render();
    const focus = cart.isBooking() && action === 'clear-form'
      ? app.querySelector(`[name^="${control.dataset.section}."]`)
      : app.querySelector(`[data-focus="${control.dataset.focus}"]`);
    focus?.focus({preventScroll:true});
    return;
  }
  if (cart.isPayment() && action !== 'accordion') savePayment();
  else save();
  render();
  if(action==='expand-transfer')app.querySelector(`[data-focus="vehicle-${transferKey(control.dataset.direction, serviceTourNumber(control))}-3"]`)?.focus({preventScroll:true});
});
app.addEventListener('input',event=>{
  const el=event.target;
  if(el.dataset.range){
    const key=el.dataset.range,i=Number(el.dataset.end),n=Number(el.value);
    const filters=activeFilters();
    if(key==='maxFlight')filters[key]=n;
    else {const range=filters[key];range[i]=i?Math.max(range[0],n):Math.min(range[1],n);el.value=range[i];}
    const values=key==='maxFlight'?[0,filters[key]]:filters[key];
    const caption=app.querySelector(`[data-range-caption="${key}"]`);caption.textContent=key==='maxFlight'?durationText(values[1]):values.map(clockText).join(' — ');
    el.setAttribute('aria-valuetext',key==='maxFlight'?durationText(values[1]):clockText(values[i]));
    const min=Number(el.min),max=Number(el.max),track=el.closest('.filter-range');track.style.setProperty('--start',((values[0]-min)/(max-min)*100)+'%');track.style.setProperty('--end',((values[1]-min)/(max-min)*100)+'%');
    refreshFilterPrices();
    if(ui.mobileFilters) app.querySelector('[data-action="apply-mobile-filters"]').textContent=mobileFilterResultLabel();
    else {
      save();
      app.querySelector('.flights-list').innerHTML = flightResults();
      app.querySelector('.desktop-tour-price strong').textContent = 'от ' + money(quote(cheapestFlight()));
    }
    return;
  }
  if(el.dataset.field&&el.type!=='radio'){
    if(mobileBooking() && /\.(birth|expiry)$/.test(el.dataset.field)) formatMobileDate(el,event.inputType);
    setPath(el.dataset.field,el.value);updateClearButtons();if(bookingFeedback().invalid.has(el.dataset.field))refreshFieldFeedback(el);saveBooking();
    if(el.dataset.field.endsWith('.passport'))updateDocumentFeedback();
    if(!cart.isBooking()&&(sectionOpen('buyer')||sectionOpen('tourists')))updateSidebar();
  }
  if(el.hasAttribute('data-comment')){activeServices(el).comment=el.value;saveServices();if(sectionOpen('additional'))updateSidebar();}
  if(el.hasAttribute('data-joint-order')){state.services.jointOrder=el.value;save();}
  if(el.hasAttribute('data-points')){
    if(!/^\d*$/.test(el.value)){el.value=paymentUI().pointsDraft;return;}
    paymentUI().pointsDraft=el.value;paymentData().pointsDraft=el.value;savePayment();
    if(paymentUI().rewardsErrors.points)setRewardsError('points',pointsError());
  }
  if(el.hasAttribute('data-promo')){paymentUI().promoDraft=el.value;paymentData().promoDraft=el.value;savePayment();if(paymentUI().rewardsErrors.promo)setRewardsError('promo','');}
  if(el.dataset.card){paymentUI().card[el.dataset.card]=el.value;}
});
app.addEventListener('change',event=>{
  const el=event.target;
  if(el.dataset.range){if(!ui.mobileFilters)render();return;}
  if(el.dataset.filter){
    const group=el.dataset.filter, filters=activeFilters();
    if(Array.isArray(filters[group]))filters[group]=el.checked?[...filters[group],el.value]:filters[group].filter(v=>v!==el.value);
    else filters[group]=el.type==='radio'?el.value:el.checked;
    if(ui.mobileFilters) {
      refreshFilterPrices();
      app.querySelector('[data-action="apply-mobile-filters"]').textContent=mobileFilterResultLabel();
    } else {save();render();}
  }else if(el.dataset.field&&el.type==='radio'){
    const feedback = bookingFeedback();
    setPath(el.dataset.field,el.value);feedback.invalid.delete(el.dataset.field);delete feedback.errors[el.dataset.field];saveBooking();render();
  }else if(el.dataset.vehicle){
    const services = activeServices(el);
    services[el.dataset.vehicle]=el.checked?Number(el.value):null;
    if (!cart.isServices()) state.flightExtras[state.selected].privateTransfer=transferSelected(services);
    saveServices();render();
  }else if(el.hasAttribute('data-joint-type')){
    state.services.jointType=el.value;ui.jointCountOpen=false;save();render();
  }else if(el.hasAttribute('data-wish')){
    const i=Number(el.dataset.wish), services=activeServices(el);services.selectedWishes=el.checked?[...services.selectedWishes,i]:services.selectedWishes.filter(v=>v!==i);saveServices();updateSidebar();
  }
});
app.addEventListener('submit',event=>{
  event.preventDefault();
  if(event.target.id==='cart-booking-form' && bookingValid()) cart.startServices();
  if(event.target.id==='booking-form'&&bookingValid()){state.visited=Math.max(2,state.visited);save();navigate(2);}
  if(event.target.id==='points-form'){
    const error=pointsError();
    if(error){setRewardsError('points',error);event.target.querySelector('input').focus();}
    else {paymentData().points=Number(paymentUI().pointsDraft);paymentData().promoCode='';paymentUI().rewardsErrors.points='';savePayment();render();}
  }
  if(event.target.id==='promo-form'){
    const code=paymentUI().promoDraft.trim().toUpperCase();
    if(!code){setRewardsError('promo','');return;}
    if(code===DEMO_PROMO.code){paymentData().promoCode=DEMO_PROMO.code;paymentData().points=0;paymentUI().rewardsErrors.promo='';savePayment();render();}
    else {setRewardsError('promo','Такого промокода или сертификата нет');event.target.querySelector('input').focus();}
  }
});
app.addEventListener('keydown',event=>{
  if (event.target.hasAttribute('data-cart-tour-tab') && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
    event.preventDefault();
    const tabs = [...event.target.parentElement.querySelectorAll('[data-cart-tour-tab]')];
    const current = tabs.indexOf(event.target);
    const step = event.key === 'ArrowLeft' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + step + tabs.length) % tabs.length;
    selectCartTourTab(tabs[next]);
    tabs[next].focus();
    return;
  }
  if(event.target.dataset.action==='payment-tab'&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
    event.preventDefault();const target=event.key==='Home'?'now':event.key==='End'?'installments':paymentUI().paymentTab==='now'?'installments':'now';const button=app.querySelector(`[data-action="payment-tab"][data-tab="${target}"]`);button.focus();button.click();return;
  }
  if((ui.modal?.startsWith('payment-info-')||ui.modal?.startsWith('finance-info-')||ui.modal==='flight-info')&&event.key==='Tab'){
    event.preventDefault();app.querySelector('dialog[open] :is(.modal-close,[autofocus])')?.focus();return;
  }
  if(event.target.hasAttribute('data-rewards-tab')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
    event.preventDefault();
    paymentUI().rewardsTab=event.key==='Home'?'points':event.key==='End'?'promo':paymentUI().rewardsTab==='promo'?'points':'promo';
    paymentData().rewardsTab=paymentUI().rewardsTab;savePayment();render();app.querySelector(`[data-focus="rewards-${paymentUI().rewardsTab}"]`)?.focus({preventScroll:true});return;
  }
  const jointCountControl=event.target.closest('.joint-count-selector');
  if(jointCountControl){
    if(event.key==='Escape'){event.preventDefault();closeJointCount(true);return;}
    if(event.key==='Tab'){closeJointCount(true);return;}
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();
      if(!ui.jointCountOpen){ui.jointCountOpen=true;render();focusJointCount(event.key==='Home'?0:event.key==='End'?JOINT_COUNTS.length-1:JOINT_COUNTS.indexOf(state.services.jointCount));return;}
      const current=event.target.dataset.count===undefined?JOINT_COUNTS.indexOf(state.services.jointCount):JOINT_COUNTS.indexOf(Number(event.target.dataset.count));
      const next=event.key==='Home'?0:event.key==='End'?JOINT_COUNTS.length-1:(current+(event.key==='ArrowDown'?1:-1)+JOINT_COUNTS.length)%JOINT_COUNTS.length;
      focusJointCount(next);return;
    }
    if(ui.jointCountOpen&&['2','3','4'].includes(event.key)){event.preventDefault();focusJointCount(JOINT_COUNTS.indexOf(Number(event.key)));return;}
  }
  const countryControl=event.target.closest('.country-selector');
  if(countryControl){
    if(event.key==='Escape'){event.preventDefault();closeCountry(true);return;}
    if(event.key==='Tab'){closeCountry(true);return;}
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();
      if(ui.countryMenu===null){ui.countryMenu=Number(countryControl.querySelector('.country-field').dataset.tourist);render();focusCountry(Math.max(0,COUNTRIES.indexOf(bookingData().tourists[ui.countryMenu].citizenship)));return;}
      const current=event.target.dataset.country===undefined?COUNTRIES.indexOf(bookingData().tourists[ui.countryMenu].citizenship):Number(event.target.dataset.country);
      const next=event.key==='Home'?0:event.key==='End'?COUNTRIES.length-1:(current+(event.key==='ArrowDown'?1:-1)+COUNTRIES.length)%COUNTRIES.length;
      focusCountry(next);return;
    }
    if(ui.countryMenu!==null&&event.key.length===1&&event.key!==' '){
      event.preventDefault();const now=Date.now();countryTypeahead=(now-countryTypedAt>800?'':countryTypeahead)+event.key.toLocaleLowerCase('ru');countryTypedAt=now;
      const match=COUNTRIES.findIndex(c=>c.toLocaleLowerCase('ru').startsWith(countryTypeahead));if(match>=0)focusCountry(match);return;
    }
  }
  if(event.target.matches('[data-action="finance-term"]')&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){
    event.preventDefault();
    const buttons=[...event.target.closest('[role="radiogroup"]').querySelectorAll('button')],index=buttons.indexOf(event.target),next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
    const button=buttons[next];
    if(mobilePayment()&&button.matches('.stage-plan'))button.scrollIntoView({block:'nearest',inline:'nearest'});
    button.focus();button.click();return;
  }
  if(!event.target.matches('.method-select'))return;
  const keys=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Home','End'];
  if(!keys.includes(event.key))return;
  event.preventDefault();
  const buttons=[...app.querySelectorAll('.method-select')];
  const index=buttons.indexOf(event.target);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'||event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
  const nextMethod=buttons[next].dataset.method;
  if(paymentUI().paymentTab==='installments')paymentData().finance.method=nextMethod;
  else {paymentUI().paymentMethod=nextMethod;paymentData().paymentMethod=paymentUI().paymentMethod;}
  savePayment();render();app.querySelector(`[data-focus="${paymentUI().paymentTab==='installments'?'finance-method-':'method-'}${nextMethod}"]`)?.focus({preventScroll:true});
});
app.addEventListener('cancel',event=>{
  if(!event.target.matches('dialog'))return;
  event.preventDefault();
  dismissDialog(event.target);
},true);
document.addEventListener('pointerdown',event=>{
  const handle = event.target.closest('.mobile-sheet-handle');
  if (!handle || !event.isPrimary) return;
  const initialY = event.clientY;
  const dialog = handle.closest('dialog');
  if(event.pointerType==='touch' && dialog.matches('.mobile-info-sheet'))return;
  const drag = new AbortController();
  handle.setPointerCapture(event.pointerId);
  handle.addEventListener('pointerup',end=>{
    if (end.clientY - initialY >= 40 && dialog.isConnected) dismissDialog(dialog);
  },{once:true,signal:drag.signal});
  handle.addEventListener('lostpointercapture',()=>drag.abort(),{once:true});
});
document.addEventListener('touchstart',event=>{
  const dialog=event.target.closest('dialog.mobile-info-sheet');
  if(!dialog || dialog===event.target || dialog.scrollTop>0 || event.touches.length!==1)return;
  const start=event.changedTouches[0];
  const swipe=new AbortController();
  dialog.addEventListener('touchcancel',()=>swipe.abort(),{once:true,signal:swipe.signal});
  dialog.addEventListener('touchend',event=>{
    swipe.abort();
    const end=Array.from(event.changedTouches).find(touch=>touch.identifier===start.identifier);
    if(!end || event.touches.length || dialog.scrollTop>0)return;
    const distance=end.clientY-start.clientY;
    if(distance>=40 && distance>Math.abs(end.clientX-start.clientX))dismissDialog(dialog);
  },{once:true,passive:true,signal:swipe.signal});
},{passive:true});
document.addEventListener('pointerdown',event=>{if(ui.countryMenu!==null&&!event.target.closest('.country-selector'))closeCountry();if(ui.jointCountOpen&&!event.target.closest('.joint-count-selector'))closeJointCount();});
window.addEventListener('popstate',()=>{ui.modal=null;ui.mobileFilters=null;ui.countryMenu=null;ui.jointCountOpen=false;routeFromUrl();render();});
mobileViewport.addEventListener('change',()=>{
  ui.mobileFilters=null;
  if(ui.modal==='tour-preview')ui.modal=null;
  render();
});
if(!Number.isFinite(state.priceCheckStartedAt)){state.priceCheckStartedAt=Date.now();save();}
setInterval(()=>{const text=priceTimerText();app.querySelectorAll('[data-timer]').forEach(el=>{if(el.textContent!==text)el.textContent=text;});},250);
const cart = createCart({
  root: app, flights: FLIGHTS, money, escape: esc, render,
  tourSections: cartTourSections,
  priceTimer: timer,
  basketSteps,
  bookingForm: cartBookingForm,
  orderPreview: (title, amount) => tourPreview(true, { title, amount }),
  bookingTourSections,
  buyerSection: (buyer, stage = 'services') => summarySection(`cart-${stage}-buyer`, 'Покупатель', buyerSummary(buyer), stage === 'pay'),
  paymentPage,
  serviceCards,
  servicePriceRows: (price, number) => priceBreakdown(price, false, `Цена тура ${number}`),
  onToursChange: () => {
    cartBookingFeedback.invalid.clear();
    cartBookingFeedback.errors = {};
  },
  tourPriceRows: (flight, price, number) => priceBreakdown({
    flight: flight.price, subtotal: price, cashback: Math.floor(price / 100),
  }, true, `Цена тура ${number}`),
  flightExtras: id => ({ ...state.flightExtras[id] }),
  photo: () => img('lodging','imgFrame','cart-hotel-photo'),
  emptyIllustration: () => img('empty-flights', 'imgPlane', 'cart-empty-illustration'),
  successPage: (total, tourCount) => successPage(total, { cartOrder: true, tourCount }),
  stayOnFlights: () => {
    ui.step = 0;
    ui.success = false;
    ui.modal = null;
    ui.mobileFilters = null;
  },
});
routeFromUrl();
startFlightLoading();
if(new URLSearchParams(location.search).has('reset'))navigate(0,true);else render();

installLodgingInfo(img,{viewport:mobileViewport,sheetHandle:mobileSheetHandle});
