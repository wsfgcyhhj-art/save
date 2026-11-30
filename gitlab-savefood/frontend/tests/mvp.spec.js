const { test, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs');
const jsQR = require('jsqr');

async function login(page, label) {
  await page.goto('/#auth');
  await page.getByRole('button', { name: label, exact: true }).click();
  await expect(page.locator('[data-screen="auth"]')).toHaveCount(0);
}

test('donor and volunteer complete delivery, earn points and redeem a decodable server QR', async ({ browser }) => {
  const donorContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const volunteerContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const donor = await donorContext.newPage();
  const volunteer = await volunteerContext.newPage();
  const errors = [];
  for (const page of [donor, volunteer]) page.on('pageerror', error => errors.push(error.message));
  try {
    await login(donor, 'Отправитель');
    for (const recycle of [false, true]) {
      await donor.goto('/#create');
      const title = `E2E ${recycle ? 'компост' : 'плов'} ${Date.now()}`;
      await donor.getByLabel('Фото еды', { exact: true }).setInputFiles(path.resolve(__dirname, '../assets/plov.jpg'));
      await donor.getByLabel('Название еды', { exact: true }).fill(title);
      await donor.getByLabel('Описание и состав').fill(recycle ? 'Овощные очистки для компоста, не для людей' : 'Свежий плов с рисом и морковью');
      await donor.getByLabel('Вес, кг').fill('3.5');
      await donor.getByLabel('Количество порций').fill('8');
      await donor.getByLabel('Дата приготовления / срок годности').fill('Приготовлено сегодня');
      await donor.getByLabel('Условия хранения').fill('В холодильнике, в герметичной таре');
      await donor.getByLabel('Адрес в Бишкеке').fill('Бишкек, проспект Чуй');
      await donor.getByLabel('Время забора').fill('Сегодня до 21:00');
      await donor.getByRole('button', { name: 'Проверить через ИИ', exact: true }).click();
      await expect(donor.getByRole('heading', { name: 'Проверьте результат' })).toBeVisible();
      await expect(donor.getByText('Локальный fallback: анализ описания')).toBeVisible();
      const created = donor.waitForResponse(r => r.url().endsWith('/api/v1/requests/') && r.request().method() === 'POST');
      await donor.getByRole('button', { name: 'Опубликовать заявку' }).click();
      const response = await created;
      expect(response.status()).toBe(201);
      const food = await response.json();
      const card = donor.locator(`[data-request-id="${food.id}"]`);
      await expect(card.getByText('Создана', { exact: true })).toBeVisible();
      expect(food.photo).toContain('/media/');
      expect((await donor.request.get(food.photo)).status()).toBe(200);
      const before = Number((await donor.getByTestId('balance').innerText()).match(/\d+/)[0]);

      if (recycle) await volunteer.goto('/#map'); else await login(volunteer, 'Волонтёр');
      await expect(volunteer.locator('#requests-map .leaflet-tile-pane')).toBeVisible();
      const found = volunteer.locator(`[data-request-id="${food.id}"]`);
      await expect(found.getByRole('heading', { name: new RegExp(title) })).toBeVisible();
      await found.getByRole('button', { name: 'Взять заявку' }).click();
      await expect(volunteer.getByRole('heading', { name: 'Проверка при заборе' })).toBeVisible();
      // Also test manual downgrade of an edible AI result.
      await volunteer.getByLabel('Категория после осмотра').selectOption('RECYCLING');
      await volunteer.getByRole('button', { name: 'Подтвердить забор' }).click();
      await expect(volunteer.getByRole('heading', { name: 'Доставка', exact: true })).toBeVisible();
      await expect(volunteer.getByLabel('Профильная точка приёма')).toContainText('Демо-');
      await volunteer.getByRole('button', { name: 'Завершить доставку', exact: true }).click();
      await expect(volunteer.getByRole('heading', { name: 'Мои доставки', exact: true })).toBeVisible();

      await donor.reload();
      await expect(donor.locator(`[data-request-id="${food.id}"]`).getByText('Доставлена', { exact: true })).toBeVisible();
      const after = Number((await donor.getByTestId('balance').innerText()).match(/\d+/)[0]);
      expect(after).toBeGreaterThan(before);
    }

    await donor.getByRole('button', { name: 'Бонусы', exact: true }).click();
    const redeemed = donor.waitForResponse(r => /\/rewards\/\d+\/redeem\/$/.test(r.url()) && r.request().method() === 'POST');
    await donor.locator('[data-reward-id]').filter({ has: donor.getByRole('heading', { name: 'Демо: кофе и круассан', exact: true }) }).getByRole('button', { name: 'Обменять' }).click();
    const coupon = await (await redeemed).json();
    await expect(donor.getByRole('dialog', { name: 'QR-код награды' })).toBeVisible();
    await expect(donor.getByTestId('coupon-token')).toHaveText(coupon.qr_code_token);
    const pixels = await donor.locator('#coupon-qr').evaluate(canvas => {
      const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      return { data: Array.from(image.data), width: image.width, height: image.height };
    });
    expect(jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)?.data).toBe(coupon.qr_code_token);
    fs.mkdirSync(path.resolve(__dirname, '../test-results/evidence'), { recursive: true });
    await donor.screenshot({ path: path.resolve(__dirname, '../test-results/evidence/coupon.jpg') });
    await volunteer.screenshot({ path: path.resolve(__dirname, '../test-results/evidence/delivery.jpg') });
    await donor.getByRole('button', { name: 'Готово', exact: true }).click();
    await donor.reload();
    await expect(donor.getByText(coupon.qr_code_token, { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await donorContext.close(); await volunteerContext.close();
  }
});

test('manager creates, revokes and restores a volunteer through the UI', async ({ page }) => {
  await login(page, 'Менеджер');
  const email = `e2e-${Date.now()}@example.test`;
  await page.getByRole('button', { name: 'Добавить волонтёра' }).click();
  await page.getByLabel('Имя и фамилия').fill('Тестовый волонтёр');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Телефон').fill('+996555010101');
  await page.getByLabel('Временный пароль').fill('Mvp-test-password-123');
  await page.getByRole('button', { name: 'Выдать доступ' }).click();
  const card = page.locator('.volunteer').filter({ hasText: email });
  await expect(card.getByText('Верифицирован', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Отозвать доступ' }).click();
  await expect(card.getByText('Доступ отозван', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Вернуть доступ' }).click();
  await expect(card.getByText('Верифицирован', { exact: true })).toBeVisible();
});
