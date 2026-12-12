const { test, expect } = require('./fixtures');

const APPLE = 'Apple Juice (1000ml)';
const CARROT = 'Carrot Juice (1000ml)';
const APPLE_PRICE = 1.99;
const CARROT_PRICE = 2.99;

test.describe('Авторизация при оформлении', () => {
  test('AUTH-01 — Авторизованный пользователь переходит к выбору адреса', async ({ shop, page }) => {
    await test.step('Добавить два товара из каталога и открыть корзину', async () => {
      await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open();
    });
    await test.step('Проверить товары, количество, стоимость и общий итог', async () => {
      await expect(shop.rows).toHaveCount(2);
      await shop.line(APPLE, 1, APPLE_PRICE); await shop.line(CARROT, 1, CARROT_PRICE); await shop.total(4.98);
    });
    await test.step('Нажать Checkout: открывается выбор адреса доставки', async () => {
      await page.locator('#checkoutButton').click();
      await expect(page).toHaveURL(/#\/address\/select$/);
      await expect(page.getByRole('heading', { name: 'Select an address' })).toBeVisible();
    });
  });
  test.describe('Гость', () => {
    test.use({ guest: true });
    test('AUTH-02 — Гость при оформлении переходит на страницу входа', async ({ shop, page }) => {
      await test.step('Без авторизации добавить два товара и открыть корзину', async () => {
        await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open();
        await expect(shop.rows).toHaveCount(2);
        await shop.line(APPLE, 1, APPLE_PRICE); await shop.line(CARROT, 1, CARROT_PRICE); await shop.total(4.98);
      });
      await test.step('Нажать Checkout: открывается форма входа', async () => {
        await page.locator('#checkoutButton').click();
        await expect(page).toHaveURL(/#\/login\?redirectUrl=%2Fbasket$/);
        await expect(page.locator('#email')).toBeVisible();
        await expect(page.locator('#password')).toBeVisible();
        await expect(page.locator('#loginButton')).toBeVisible();
      });
    });
  });
});

test.describe('Добавление товаров', () => {
  test('ADD-01 — Добавление одного товара', async ({ shop }) => {
    await test.step('Добавить яблочный сок и открыть корзину', async () => { await shop.add(APPLE, 1); await shop.open(); });
    await test.step('В корзине одна позиция, количество 1, цена и итог 1.99', async () => {
      await expect(shop.rows).toHaveCount(1); await shop.line(APPLE, 1, APPLE_PRICE); await shop.total(1.99);
    });
  });
  test('ADD-02 — Повторное добавление объединяет товар в одну позицию', async ({ shop }) => {
    await test.step('Дважды добавить тот же товар из каталога', async () => { await shop.add(APPLE, 1); await shop.add(APPLE, 2); await shop.open(); });
    await test.step('Одна позиция, количество 2, стоимость 3.98', async () => {
      await expect(shop.rows).toHaveCount(1); await shop.line(APPLE, 2, APPLE_PRICE); await shop.total(3.98);
    });
  });
  test('ADD-03 — Разные товары отображаются отдельными позициями', async ({ shop }) => {
    await test.step('Добавить два разных товара', async () => { await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open(); });
    await test.step('Проверить обе позиции, цены и сумму 4.98', async () => {
      await expect(shop.rows).toHaveCount(2); await shop.line(APPLE, 1, APPLE_PRICE); await shop.line(CARROT, 1, CARROT_PRICE); await shop.total(4.98);
    });
  });
  test('ADD-04 — Счётчик растёт при добавлении из каталога и через плюс в корзине', async ({ shop }) => {
    await test.step('Начальный счётчик 0; после добавления из каталога — 1', async () => {
      await expect(shop.counter).toHaveText('0'); await shop.add(APPLE, 1);
    });
    await test.step('Нажать плюс в корзине: количество и счётчик равны 2', async () => {
      await shop.open(); await shop.plus(APPLE, 2); await expect(shop.counter).toHaveText('2'); await shop.total(3.98);
    });
  });
});

test.describe('Изменение количества и границы', () => {
  test('QTY-01 — Увеличение количества пересчитывает стоимость', async ({ shop }) => {
    await test.step('Подготовить товар в количестве 1', async () => { await shop.add(APPLE, 1); await shop.open(); });
    await test.step('Нажать плюс и проверить количество 2, стоимость 3.98', async () => {
      await shop.plus(APPLE, 2); await shop.line(APPLE, 2, APPLE_PRICE); await shop.total(3.98);
    });
  });
  test('QTY-02 — Уменьшение количества пересчитывает стоимость', async ({ shop }) => {
    await test.step('Подготовить товар в количестве 2', async () => { await shop.add(APPLE, 1); await shop.open(); await shop.plus(APPLE, 2); });
    await test.step('Нажать минус и проверить количество 1, стоимость 1.99', async () => {
      await shop.minus(APPLE, 1); await shop.line(APPLE, 1, APPLE_PRICE); await shop.total(1.99);
    });
  });
  test('QTY-03 — Количество нельзя уменьшить ниже единицы', async ({ shop, page }) => {
    await test.step('Добавить одну единицу товара', async () => { await shop.add(APPLE, 1); await shop.open(); });
    await test.step('Нажать минус при количестве 1; дождаться ответа сервера', async () => {
      const response = page.waitForResponse(r => /\/api\/BasketItems\/\d+$/.test(r.url()) && r.request().method() === 'PUT');
      await shop.minus(APPLE, 1); expect((await response).ok()).toBeTruthy();
    });
    await test.step('Товар остаётся в количестве 1, сумма и счётчик не изменяются', async () => {
      await shop.line(APPLE, 1, APPLE_PRICE); await shop.total(1.99); await expect(shop.counter).toHaveText('1');
    });
  });
  test('QTY-04 — Превышение лимита покупки отклоняется', async ({ shop, page, request }) => {
    const products = (await (await request.get('/rest/products/search')).json()).data;
    const quantities = (await (await request.get('/api/Quantitys')).json()).data;
    const limited = quantities.filter(q => q.limitPerUser > 0 && q.quantity > q.limitPerUser).sort((a,b) => a.limitPerUser-b.limitPerUser)[0];
    expect(limited, 'В тестовых данных должен быть товар с лимитом').toBeTruthy();
    const product = products.find(p => p.id === limited.ProductId);
    await test.step(`Добавить товар «${product.name}» до лимита ${limited.limitPerUser}`, async () => {
      await shop.add(product.name, 1); await shop.open();
      for(let n=2;n<=limited.limitPerUser;n++) await shop.plus(product.name, n);
    });
    await test.step('Попытка увеличить количество сверх лимита: ответ 400 и сообщение', async () => {
      const response = page.waitForResponse(r => /\/api\/BasketItems\/\d+$/.test(r.url()) && r.request().method() === 'PUT');
      await shop.row(product.name).locator('button').filter({ has: page.locator('[data-icon="plus-square"]') }).click();
      expect((await response).status()).toBe(400);
      await expect(page.locator('mat-snack-bar-container.errorBar')).toContainText(`You can order only up to ${limited.limitPerUser}`);
    });
    await test.step('Количество, стоимость и счётчик остались в допустимых пределах', async () => {
      await shop.line(product.name, limited.limitPerUser, product.price);
      await shop.total(product.price * limited.limitPerUser);
      await expect(shop.counter).toHaveText(String(limited.limitPerUser));
    });
  });
});

test.describe('Удаление товаров', () => {
  test('DEL-01 — Удаление одной позиции сохраняет другую', async ({ shop }) => {
    await test.step('Добавить два разных товара', async () => { await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open(); });
    await test.step('Удалить яблочный сок', async () => { await shop.remove(APPLE); });
    await test.step('Остался только морковный сок, итог 2.99', async () => {
      await expect(shop.rows).toHaveCount(1); await shop.line(CARROT, 1, CARROT_PRICE); await shop.total(2.99);
    });
  });
  test('DEL-02 — Удаление последнего товара очищает корзину', async ({ shop, page }) => {
    await test.step('Добавить единственный товар и удалить его', async () => { await shop.add(APPLE, 1); await shop.open(); await shop.remove(APPLE); });
    await test.step('Пустая корзина, итог и счётчик 0, Checkout недоступен', async () => {
      await expect(shop.rows).toHaveCount(0); await shop.total(0); await expect(shop.counter).toHaveText('0'); await expect(page.locator('#checkoutButton')).toBeDisabled();
    });
  });
  test('DEL-03 — Счётчик уменьшается при удалении единицы и всей позиции', async ({ shop }) => {
    await test.step('Добавить две единицы яблочного сока и одну морковного: счётчик 3', async () => {
      await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open(); await shop.plus(APPLE, 2); await expect(shop.counter).toHaveText('3');
    });
    await test.step('Уменьшить количество на одну единицу: счётчик 2', async () => {
      await shop.minus(APPLE, 1); await expect(shop.counter).toHaveText('2'); await shop.total(4.98);
    });
    await test.step('Удалить оставшуюся единицу яблочного сока: счётчик 1', async () => {
      await shop.remove(APPLE); await expect(shop.counter).toHaveText('1'); await shop.line(CARROT, 1, CARROT_PRICE); await shop.total(2.99);
    });
  });
});

test.describe('Расчёт стоимости', () => {
  test('SUM-01 — Итог для двух разных товаров в количествах 2 и 3', async ({ shop }) => {
    await test.step('Добавить два разных товара', async () => { await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open(); });
    await test.step('Установить количество первого 2, второго 3', async () => {
      await shop.plus(APPLE, 2); await shop.plus(CARROT, 2); await shop.plus(CARROT, 3);
    });
    await test.step('Проверить 1.99 × 2 + 2.99 × 3 = 12.95; счётчик 5', async () => {
      await shop.line(APPLE, 2, APPLE_PRICE); await shop.line(CARROT, 3, CARROT_PRICE); await shop.total(12.95); await expect(shop.counter).toHaveText('5');
    });
  });
  test('SUM-02 — У изначально пустой корзины итог равен нулю', async ({ shop, page }) => {
    await test.step('Открыть корзину нового пользователя без добавления товаров', async () => { await shop.open(); });
    await test.step('Нет позиций, сумма и счётчик 0, Checkout недоступен', async () => {
      await expect(shop.rows).toHaveCount(0); await shop.total(0); await expect(shop.counter).toHaveText('0'); await expect(page.locator('#checkoutButton')).toBeDisabled();
    });
  });
});

test.describe('Сохранение корзины', () => {
  test('SAVE-01 — Состав и количество сохраняются после обновления страницы', async ({ shop, page }) => {
    await test.step('Добавить два разных товара и увеличить количество первого до 2', async () => {
      await shop.add(APPLE, 1); await shop.add(CARROT, 2); await shop.open(); await shop.plus(APPLE, 2);
    });
    await test.step('Обновить страницу браузера', async () => { await page.reload(); });
    await test.step('Сохранились две позиции, количества 2 и 1, итог 6.97, счётчик 3', async () => {
      await expect(shop.rows).toHaveCount(2); await shop.line(APPLE, 2, APPLE_PRICE); await shop.line(CARROT, 1, CARROT_PRICE); await shop.total(6.97); await expect(shop.counter).toHaveText('3');
    });
  });
  test('SAVE-02 — Корзина сохраняется при переходе в каталог и обратно', async ({ shop }) => {
    await test.step('Добавить товар и установить количество 2', async () => { await shop.add(APPLE, 1); await shop.open(); await shop.plus(APPLE, 2); });
    await test.step('Перейти в каталог и вернуться в корзину через навигацию', async () => { await shop.catalog(); await shop.open(); });
    await test.step('Сохранились одна позиция, количество 2, итог 3.98 и счётчик 2', async () => {
      await expect(shop.rows).toHaveCount(1); await shop.line(APPLE, 2, APPLE_PRICE); await shop.total(3.98); await expect(shop.counter).toHaveText('2');
    });
  });
});

test.describe('Гостевая корзина', () => {
  test.use({ guest: true });
  test('GUEST-01 — Гость может добавить товар в корзину', async ({ shop }) => {
    await test.step('Без авторизации добавить товар и открыть корзину', async () => { await shop.add(APPLE, 1); await shop.open(); });
    await test.step('Одна позиция, количество 1, корректная стоимость и счётчик', async () => {
      await expect(shop.rows).toHaveCount(1); await shop.line(APPLE, 1, APPLE_PRICE); await shop.total(1.99); await expect(shop.counter).toHaveText('1');
    });
  });
});
