const { test: base, expect } = require('@playwright/test');
const { randomUUID } = require('node:crypto');

const test = base.extend({
  guest: [false, { option: true }],
  shop: async ({ page, request, context, guest, baseURL }, use) => {
    let authentication;
    if (!guest) {
      await base.step('Подготовка: создать отдельного пользователя и пустую корзину через API', async () => {
        const credentials = { email: `cart-${randomUUID()}@example.test`, password: 'CartWorkshop7!2026' };
        const registration = await request.post('/api/Users', { data: credentials });
        expect(registration.ok(), 'Создание тестового пользователя').toBeTruthy();
        const login = await request.post('/rest/user/login', { data: credentials });
        expect(login.ok(), 'Авторизация тестового пользователя').toBeTruthy();
        authentication = (await login.json()).authentication;
        await context.addCookies([{ name: 'token', value: authentication.token, url: baseURL }]);
      });
    }
    await page.addInitScript(({ authentication }) => {
      localStorage.setItem('language', 'en');
      localStorage.setItem('welcomebanner_status', 'dismiss');
      if (authentication) {
        localStorage.setItem('token', authentication.token);
        sessionStorage.setItem('bid', String(authentication.bid));
      }
    }, { authentication });
    await page.goto('/');
    await expect(page.locator('app-product').first()).toBeVisible();
    const welcome = page.getByRole('button', { name: 'Close Welcome Banner' });
    if (await welcome.isVisible()) await welcome.click();
    const cookies = page.getByRole('button', { name: 'dismiss cookie message' });
    if (await cookies.isVisible()) await cookies.click();

    const shop = new CartPage(page);
    await use(shop);
  }
});

class CartPage {
  constructor(page) {
    this.page = page;
    this.rows = page.locator('app-purchase-basket mat-row');
    this.counter = page.getByRole('button', { name: 'Show the shopping cart', exact: true }).locator('.warn-notification');
  }
  row(name) { return this.rows.filter({ has: this.page.locator('.mat-column-product', { hasText: name }) }); }
  async open() {
    await this.page.getByRole('button', { name: 'Show the shopping cart', exact: true }).click();
    await expect(this.page).toHaveURL(/#\/basket$/);
    await expect(this.page.locator('#price')).toBeVisible();
  }
  async catalog() {
    await this.page.getByRole('button', { name: 'Back to homepage' }).click();
    await expect(this.page.locator('app-product').first()).toBeVisible();
  }
  async add(name, expectedCounter) {
    let card = this.page.locator('app-product').filter({ hasText: name });
    if (!(await card.count())) {
      await this.page.goto(`/#/search?q=${encodeURIComponent(name)}`);
      await expect(card).toHaveCount(1);
    }
    await card.getByRole('button', { name: 'Add to Basket', exact: true }).click();
    await expect(this.counter).toHaveText(String(expectedCounter));
  }
  async quantity(name, count) {
    await expect(this.row(name).locator('.mat-column-quantity > span.cell-initial-font')).toHaveText(String(count));
  }
  async line(name, count, price) {
    await expect(this.row(name)).toHaveCount(1);
    await this.quantity(name, count);
    // В строке показана цена за единицу; количество учитывается в общем итоге.
    await expect(this.row(name).locator('.mat-column-price')).toHaveText(`${Number(price.toFixed(2))}¤`);
  }
  async total(value) {
    await expect(this.page.locator('#price')).toHaveText(`Total Price: ${Number(value.toFixed(2))}¤`);
  }
  async plus(name, count) {
    await this.row(name).locator('button').filter({ has: this.page.locator('[data-icon="plus-square"]') }).click();
    await this.quantity(name, count);
  }
  async minus(name, count) {
    await this.row(name).locator('button').filter({ has: this.page.locator('[data-icon="minus-square"]') }).click();
    await this.quantity(name, count);
  }
  async remove(name) {
    await this.row(name).locator('.mat-column-remove button').click();
    await expect(this.row(name)).toHaveCount(0);
  }
}

test.afterEach(async ({ page }, testInfo) => {
  if (!page.isClosed()) {
    await testInfo.attach('Состояние интерфейса в конце теста', {
      body: await page.screenshot({ fullPage: true }), contentType: 'image/png'
    });
  }
});

module.exports = { test, expect };
