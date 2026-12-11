import { expect, test } from '@playwright/test';

function futureDate(daysAhead: number) {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

test('опубликованное приложение: вход, добавление, архив и сохранение', async ({ browser }) => {
  // Use a fresh browser context so this smoke run cannot reuse another profile.
  const context = await browser.newContext();
  const page = await context.newPage();
  const username = `pw-smoke-${Date.now()}`;

  try {
    await page.goto('https://ko-tisha.github.io/sest-snachala/');
    await expect(page).toHaveURL(/^https:\/\/ko-tisha\.github\.io\/sest-snachala\//);
    await expect(page.getByRole('heading', { name: 'С возвращением' })).toBeVisible();

    await page.getByRole('textbox', { name: /Имя пользователя/ }).fill(username);
    await page.getByLabel(/Пароль/).fill('demo-only-password');
    await page.getByRole('button', { name: /Войти/ }).click();
    await expect(page.getByRole('heading', { name: 'Что съесть в первую очередь?' })).toBeVisible();

    await page.getByLabel('Название продукта').fill('Йогурт');
    await page.getByPlaceholder('Выберите категорию').click();
    await page.getByRole('option', { name: 'Молочные' }).click();
    await page.getByLabel('Годен до').fill(futureDate(30));
    await page.getByRole('button', { name: /Добавить продукт/ }).click();

    const activeProduct = page.locator('.product-card').filter({ hasText: 'Йогурт' });
    await expect(activeProduct).toBeVisible();
    await activeProduct.getByRole('button', { name: 'Съедено' }).click();
    await expect(activeProduct).toHaveCount(0);

    await page.getByRole('tab', { name: /Съедено/ }).click();
    const archivedProduct = page.locator('.product-card').filter({ hasText: 'Йогурт' });
    await expect(archivedProduct).toBeVisible();
    await expect(archivedProduct.getByText('Съедено', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Что съесть в первую очередь?' })).toBeVisible();
    await page.getByRole('tab', { name: /Съедено/ }).click();
    const restoredProduct = page.locator('.product-card').filter({ hasText: 'Йогурт' });
    await expect(restoredProduct).toBeVisible();
    await expect(restoredProduct.getByText('Съедено', { exact: true })).toBeVisible();
  } finally {
    await context.close();
  }
});
