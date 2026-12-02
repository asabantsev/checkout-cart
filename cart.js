import { bookingErrors, CHEAPEST_VEHICLE_INDEX, freshState, orderDiscounts, totals } from './model.js?v=cart-order-payment';

const KEY = 'level-travel-shared-trip-cart-v1';
const HOTEL = 'Ozkaymak Falez Hotel';
const TRAVEL_DATES = '13–20 ноября';
const DATES = TRAVEL_DATES + ' · 7 ночей';
const ROUTES = ['basket', 'travellers', 'services', 'pay', 'success', 'order'];
const TOUR_COUNT_LABELS = { one: 'тур', few: 'тура', many: 'туров', other: 'тура' };
const tourPlural = new Intl.PluralRules('ru');

export function createCart({ root, flights, money, escape, photo, emptyIllustration, successPage, tourSections, flightExtras, priceTimer, tourPriceRows, basketSteps, bookingForm, orderPreview, bookingTourSections, buyerSection, serviceCards, servicePriceRows, paymentPage, onToursChange, render, stayOnFlights }) {
  let state = { tours: [], details: {}, order: null };
  let route = null;
  try {
    if (new URLSearchParams(location.search).has('reset')) sessionStorage.removeItem(KEY);
    const saved = JSON.parse(sessionStorage.getItem(KEY));
    if (Array.isArray(saved?.tours) && saved.details) state = saved;
  } catch { /* The prototype also runs without session storage. */ }

  if (!state.booking) {
    const { buyer, tourists } = freshState();
    buyer.email = state.details.email ?? '';
    buyer.phone = state.details.phone ?? '';
    state.booking = {
      buyer,
      tourists: state.tours.flatMap(tour => tourists.map((defaults, index) => {
        const key = `${tour.number}-${index}`;
        const [firstName = '', ...lastName] = (state.details[`name-${key}`] ?? '').trim().split(/\s+/);
        return { ...defaults, firstName, lastName: lastName.join(' '), passport: state.details[`passport-${key}`] ?? '' };
      })),
    };
  }

  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* Optional. */ }
  }

  function readRoute() {
    const requested = new URLSearchParams(location.search).get('cart');
    route = ROUTES.includes(requested) ? requested : null;
    if (['success', 'order'].includes(route) && !state.order) route = 'basket';
    const needsBooking = route === 'services' || (route === 'pay' && !state.details.email);
    if (needsBooking && Object.keys(bookingErrors(state.booking)).length) route = 'travellers';
    if (['travellers', 'services', 'pay'].includes(route) && !state.tours.length) route = 'basket';
  }

  function go(next) {
    const params = new URLSearchParams();
    if (next) params.set('cart', next);
    const url = new URL(location.href);
    url.search = params.toString();
    history.pushState({}, '', url);
    readRoute();
    if (!isPage()) stayOnFlights();
    render();
    window.scrollTo(0, 0);
    root.querySelector('main h1')?.focus({ preventScroll: true });
  }

  const isPage = () => route !== null;
  const isBooking = () => route === 'travellers';
  const isServices = () => route === 'services';
  const isPayment = () => route === 'pay';
  const isSuccess = () => route === 'success';
  const paymentData = () => state.payment ??= {};
  const bookingData = () => state.booking;
  const serviceFlight = tour => flights.find(flight => flight.id === tour.flight);
  function tourServices(tour) {
    if (!tour.services) {
      const transfer = Boolean(tour.extras?.privateTransfer) && !serviceFlight(tour).includedPrivateTransfer;
      const vehicle = transfer ? CHEAPEST_VEHICLE_INDEX : null;
      tour.services = { ...freshState().services, transfer, toHotel: vehicle, toAirport: vehicle };
    }
    return tour.services;
  }
  const count = () => state.tours.length;
  const countLabel = () => `${count()} ${TOUR_COUNT_LABELS[tourPlural.select(count())]}`;
  const hasFlight = flight => state.tours.some(tour => tour.flight === flight);
  const total = tours => tours.reduce((sum, tour) => sum + tour.price, 0);
  const title = index => `${index + 1}-й тур`;

  function button(label, action, style = 'secondary', attributes = '') {
    return `<button type="button" class="button ${style}" data-cart-action="${action}" ${attributes}>${label}</button>`;
  }

  function entry(flight, price, icon, inCart, { compact = false } = {}) {
    const focus = `data-focus="cart-entry-${flight}"`;
    const iconLabel = `<span class="cart-action-icon">${icon}</span>`;
    if (inCart) {
      const label = compact ? iconLabel : 'В корзине';
      const name = compact ? 'aria-label="В корзине, открыть корзину" title="Открыть корзину"' : '';
      return button(label, 'basket', 'secondary small cart-saved', `${focus} ${name}`);
    }
    const name = 'aria-label="В корзину" title="В корзину"';
    return button(iconLabel, 'add', 'secondary small', `${focus} ${name} data-flight-id="${flight}" data-price="${price}"`);
  }

  function headerButton(icon) {
    const quantity = count();
    const label = quantity ? `Корзина, ${countLabel()}` : 'Корзина';
    const active = route === 'basket';
    return `<button type="button" class="header-item cart-header-button" aria-label="${label}" ${active ? 'aria-current="page"' : ''} data-cart-action="basket" data-focus="cart-header">
      <span class="cart-action-icon">${icon(active ? 'basket-active' : 'basket')}</span>
      <span>Корзина</span>${quantity ? `<small class="list-count" aria-hidden="true">${quantity}</small>` : ''}
    </button>`;
  }

  function tourCard(tour, index, details) {
    const flight = flights.find(item => item.id === tour.flight);
    const names = [0, 1].map(index => details?.[`name-${tour.number}-${index}`]).filter(Boolean);
    return `<article class="panel cart-tour">
      <div class="cart-tour-top">${photo()}<div><p class="muted">${title(index)} · 2 взрослых</p><h2>${HOTEL}</h2><p>${DATES}</p></div><strong>${money(tour.price)}</strong></div>
      <dl class="cart-flights"><div><dt>Туда</dt><dd>${flight.outbound} · ${flight.outTime}–${flight.outArrival} · ${flight.outAirport}</dd></div><div><dt>Обратно</dt><dd>${flight.back} · ${flight.backTime}–${flight.backArrival} · ${flight.backAirport}</dd></div></dl>
      ${names.length ? `<p class="cart-names">${names.map(escape).join(' · ')}</p>` : ''}
    </article>`;
  }

  function tourHeading(index, { id = '', controls = '' } = {}) {
    return `<header class="tourist-heading cart-basket-tour-heading">
      <div class="form-heading-row">
        <h2${id ? ` id="${id}"` : ''}>${title(index)}</h2>
        ${controls}
      </div>
      <p class="muted">Анталья, Турция · ${TRAVEL_DATES} · 2 взрослых</p>
    </header>`;
  }

  function basketTourCard(tour, index, mobile) {
    const flight = flights.find(item => item.id === tour.flight);
    const remove = `<button type="button" class="clear-form" data-cart-action="remove" data-tour="${tour.number}" aria-label="Удалить тур ${index + 1}">Удалить тур</button>`;
    const controls = `<strong class="cart-basket-tour-price">${money(tour.price)}</strong>${mobile ? '' : remove}`;
    return `<article class="summary-card cart-tour cart-basket-tour" aria-label="${title(index)}">
      ${tourHeading(index, { controls })}
      ${tourSections(flight, tour)}
      ${mobile ? `<footer class="cart-basket-tour-footer">${remove}</footer>` : ''}
    </article>`;
  }

  function basketSummary(bookingTours = '', services = false, discount = null) {
    const prices = services ? state.tours.map(serviceTotal) : [];
    const amount = discount?.total ?? (services ? prices.reduce((sum, price) => sum + price.total, 0) : total(state.tours));
    return `<aside class="summary-card" aria-label="Ваш заказ">
      ${bookingTours}
      <section class="summary-section cart-basket-cost">
        <h2>Стоимость</h2>
        ${state.tours.map((tour, index) => services
          ? servicePriceRows(prices[index], index + 1)
          : tourPriceRows(serviceFlight(tour), tour.price, index + 1)).join('')}
        ${discount?.points || discount?.promoDiscount ? `<div class="price-rows"><div><span class="muted">${discount.points ? 'Баллы Level.Travel' : 'Промокод'}</span><strong>− ${money(discount.points || discount.promoDiscount)}</strong></div></div>` : ''}
      </section>
      <div class="summary-total"><strong>Итого</strong><strong class="total-amount">${money(amount)}</strong></div>
    </aside>`;
  }

  function summary(tours, amount = total(tours)) {
    return `<aside class="panel cart-summary"><h2>Ваш заказ</h2>
      <dl>${tours.map((tour, index) => `<div><dt>${title(index)} · 2 взрослых</dt><dd>${money(tour.price)}</dd></div>`).join('')}</dl>
      <div class="cart-total"><span>Итого</span><strong>${money(amount)}</strong></div></aside>`;
  }

  function bookingPage(mobile) {
    const groups = state.tours.map((_, index) => {
      const id = `booking-tour-${index}`;
      return { id, heading: tourHeading(index, { id }) };
    });
    const controls = `<button type="submit" form="cart-booking-form" class="button primary">Дальше</button>${priceTimer()}`;
    const sidebar = mobile
      ? `<div class="mobile-checkout-actions">${controls}</div>`
      : `<div class="order-sidebar cart-booking-sidebar">${orderSummary()}${controls}</div>`;
    return `<div class="checkout-layout cart-booking-layout">${bookingForm(groups)}${sidebar}</div>`;
  }

  function bookingTourDetails() {
    return state.tours.map((tour, index) => {
      const tourists = isServices() || isPayment() ? state.booking.tourists.slice(index * 2, index * 2 + 2) : undefined;
      const displayTour = tourists && tour.services
        ? { ...tour, extras: { ...tour.extras, privateTransfer: tour.services.transfer && (tour.services.toHotel !== null || tour.services.toAirport !== null) } }
        : tour;
      return bookingTourSections(serviceFlight(tour), displayTour, title(index), tourists, route);
    }).join('');
  }

  function serviceTotal(tour) {
    return totals({ selected: tour.flight, flightExtras: { [tour.flight]: tour.extras ?? {} }, services: tourServices(tour) });
  }

  function servicesSubtotal() {
    return state.tours.reduce((sum, tour) => sum + serviceTotal(tour).total, 0);
  }

  function paymentTotals() {
    const subtotal = servicesSubtotal();
    return { subtotal, ...orderDiscounts(subtotal, paymentData()) };
  }

  function orderSummary() {
    const details = bookingTourDetails();
    if (isBooking()) return basketSummary(details);
    return basketSummary(details + buyerSection(state.booking.buyer, route), true, isPayment() ? paymentTotals() : null);
  }

  function checkoutSnapshot() {
    const details = { ...state.details };
    const tours = state.tours.map((tour, index) => {
      state.booking.tourists.slice(index * 2, index * 2 + 2).forEach((tourist, person) => {
        const name = [tourist.firstName, tourist.lastName].filter(Boolean).join(' ');
        if (name) details[`name-${tour.number}-${person}`] = name;
      });
      return { ...tour, price: serviceTotal(tour).total };
    });
    return { tours, details, total: paymentTotals().total };
  }

  function servicesPage(mobile) {
    const groups = state.tours.map((tour, index) => {
      const id = `services-tour-${index}`;
      const cards = serviceCards({
        services: tourServices(tour),
        flight: serviceFlight(tour),
        tourNumber: tour.number,
        tourLabel: title(index),
      });
      return `<section class="cart-services-tour" aria-labelledby="${id}">
        ${tourHeading(index, { id })}
        <div class="main-column cart-service-cards">${cards}</div>
      </section>`;
    }).join('');
    const controls = button('Перейти к оплате', 'pay', 'primary') + priceTimer();
    const sidebar = mobile
      ? `<div class="mobile-checkout-actions">${controls}</div>`
      : `<div class="order-sidebar cart-booking-sidebar">${orderSummary()}${controls}</div>`;
    return `<div class="checkout-layout cart-booking-layout cart-services-layout">
      <div class="main-column">${groups}</div>${sidebar}
    </div>`;
  }

  function page(header, mobile) {
    const step = ['basket', 'travellers', 'services', 'pay'].indexOf(route);
    document.title = ({ basket: 'Корзина', travellers: 'Бронирование', services: 'Полезные услуги', pay: 'Оплата', success: 'Заказ оплачен', order: 'Мой заказ' })[route] + ' — Level.Travel';
    const pageTitle = ({ basket: 'Корзина', travellers: 'Бронирование', services: 'Полезные услуги', pay: 'Оплата', success: 'Заказ оплачен', order: 'Заказ № 368175269' })[route];
    if (route === 'basket' && !count()) {
      return `<div class="fixed-page">${header}<main class="checkout-page cart-page cart-empty-page">
        ${basketSteps(1, { emptyBasket: true })}
        <div class="success-copy">
          ${emptyIllustration()}
          <h1 tabindex="-1">Корзина пока пуста</h1>
          <p>Добавьте тур, чтобы оформить его отдельно или вместе с другим туром.</p>
        </div>
        ${button('Выбрать тур', 'flights', 'primary')}
      </main></div>`;
    }
    if (isSuccess()) {
      const amount = state.order.total ?? total(state.order.tours);
      return `<div class="fixed-page">${header}${successPage(amount, state.order.tours.length)}</div>`;
    }
    const navigation = step >= 0 ? basketSteps(step + 1) : '';
    let content;
    let back = '';
    if (route === 'basket') {
      content = `<div class="cart-layout cart-basket-layout"><div class="cart-stack">${state.tours.map((tour, index) => basketTourCard(tour, index, mobile)).join('')}<div class="panel cart-more"><div><h2>Едете вместе?</h2><p class="muted">Подберите ещё один тур в этот же отель на те же даты.</p></div>${button('Подобрать ещё тур', 'flights')}</div></div>
            <div class="order-sidebar cart-basket-sidebar">
              ${basketSummary()}
              ${button('Перейти к оформлению', 'travellers', 'primary')}
              ${priceTimer()}
            </div></div>`;
    } else if (route === 'travellers') {
      content = bookingPage(mobile);
    } else if (isServices()) {
      content = servicesPage(mobile);
    } else if (isPayment()) {
      content = paymentPage();
    } else {
      back = button('← К выбору перелёта', 'flights', 'cart-text-button');
      content = `<p class="cart-order-meta"><span>Мои заказы</span><strong>Оплачен</strong></p><div class="cart-layout">
        <div class="cart-stack">${state.order.tours.map((tour, index) => `<details class="cart-order-tour"><summary><span>${title(index)} · ${HOTEL}</span><span>В обработке</span></summary>${tourCard(tour, index, state.order.details)}</details>`).join('')}</div>
        ${summary(state.order.tours, state.order.total)}</div>`;
    }
    let preview = '';
    if (mobile && (isBooking() || isServices() || isPayment())) {
      const amount = isPayment() ? paymentTotals().total : isServices() ? servicesSubtotal() : total(state.tours);
      preview = orderPreview(countLabel(), amount);
    }
    return `<div class="fixed-page">${header}<main class="checkout-page cart-page">${preview}${navigation}${back}<div class="page-heading"><h1 tabindex="-1">${pageTitle}</h1>${route === 'basket' && count() ? '<p>Оформите выбранные туры одним заказом</p>' : isBooking() ? '<p>Заполните данные покупателя и туристов</p>' : isServices() ? '<p>Сделайте свой отдых более комфортным</p>' : isPayment() ? '<p>Осталось всё проверить и оплатить онлайн картой или в рассрочку</p>' : ''}</div>${content}</main></div>`;
  }

  root.addEventListener('click', event => {
    const control = event.target.closest('[data-cart-action]');
    if (!control || control.disabled) return;
    const action = control.dataset.cartAction;
    if (action === 'add') {
      const flight = control.dataset.flightId;
      if (hasFlight(flight)) { go('basket'); return; }
      const number = Math.max(0, ...state.tours.map(tour => tour.number)) + 1;
      state.tours.push({ number, flight, price: Number(control.dataset.price), extras: flightExtras(flight) });
      state.booking.tourists.push(...freshState().tourists);
      onToursChange();
      save();
      render();
    } else if (action === 'remove') {
      const number = Number(control.dataset.tour);
      const index = state.tours.findIndex(tour => tour.number === number);
      if (index === -1) return;
      state.tours.splice(index, 1);
      state.booking.tourists.splice(index * 2, 2);
      onToursChange();
      for (const key of Object.keys(state.details)) {
        if (key.startsWith(`name-${number}-`) || key.startsWith(`passport-${number}-`)) delete state.details[key];
      }
      save();
      render();
      root.querySelector('main h1')?.focus({ preventScroll: true });
    } else {
      go(action === 'flights' ? null : action);
    }
  });

  function completePayment() {
    state.order = checkoutSnapshot();
    state.tours = [];
    state.details = {};
    state.payment = {};
    const { buyer } = freshState();
    state.booking = { buyer, tourists: [] };
    onToursChange();
    save();
    go('success');
  }

  return { readRoute, isPage, isBooking, isServices, isPayment, isSuccess, orderSummary, paymentData, paymentTotals, completePayment, bookingData, saveBooking: save, startServices: () => go('services'), servicesFor: number => tourServices(state.tours.find(tour => tour.number === number)), hasFlight, entry, headerButton, page };
}
