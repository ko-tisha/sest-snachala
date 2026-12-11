import { MantineProvider } from '@mantine/core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';

function renderApp() {
  return render(
    <MantineProvider>
      <App />
    </MantineProvider>,
  );
}

async function signIn(user = userEvent.setup()) {
  await user.type(screen.getByLabelText(/Имя пользователя/), 'Анна');
  await user.type(screen.getByLabelText(/Пароль/), 'демо-пароль');
  await user.click(screen.getByRole('button', { name: /Войти/ }));
  await screen.findByRole('heading', { name: 'Что съесть в первую очередь?' });
  return user;
}

async function fillMilkForm(
  user: ReturnType<typeof userEvent.setup>,
  includeName: boolean,
  includeDate: boolean,
  expiresOn = '2026-12-11',
) {
  if (includeName) await user.type(screen.getByLabelText('Название продукта'), 'Молоко');
  await user.click(screen.getByPlaceholderText('Выберите категорию'));
  await user.click(await screen.findByRole('option', { name: 'Молочные' }));
  if (includeDate) {
    await user.type(screen.getByLabelText('Годен до'), expiresOn);
  }
}

function expectStat(label: string, value: string) {
  expect(within(screen.getByText(label).parentElement as HTMLElement).getByText(value)).toBeInTheDocument();
}

describe('основные сценарии приложения', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('выполняет демо-вход и показывает главный экран', async () => {
    const user = userEvent.setup();
    renderApp();

    await signIn(user);

    expect(screen.getByText('Анна')).toBeInTheDocument();
    expect(window.localStorage.getItem('eat-first:session:v1')).toBe('{"username":"Анна"}');
  });

  it('добавляет молоко и показывает срок годности завтра', async () => {
    const user = userEvent.setup();
    renderApp();
    await signIn(user);
    await fillMilkForm(user, true, true);

    await user.click(screen.getByRole('button', { name: /Добавить продукт/ }));

    const product = await screen.findByText('Молоко');
    expect(product).toBeInTheDocument();
    const productCard = product.closest('.product-card');
    expect(productCard).not.toBeNull();
    expect(within(productCard as HTMLElement).getByText('Истекает завтра')).toBeInTheDocument();
  });

  it('показывает ошибку и не добавляет продукт с пустым названием', async () => {
    const user = userEvent.setup();
    renderApp();
    await signIn(user);
    await fillMilkForm(user, false, true);

    await user.click(screen.getByRole('button', { name: /Добавить продукт/ }));

    expect(await screen.findByText('Введите название продукта')).toBeInTheDocument();
    expect(screen.queryByText('Молоко')).not.toBeInTheDocument();
    expect(within(screen.getByText('Всего продуктов').parentElement as HTMLElement).getByText('0')).toBeInTheDocument();
  });

  it('показывает ошибку и не добавляет продукт без даты', async () => {
    const user = userEvent.setup();
    renderApp();
    await signIn(user);
    await fillMilkForm(user, true, false);

    await user.click(screen.getByRole('button', { name: /Добавить продукт/ }));

    expect(await screen.findByText('Укажите срок годности')).toBeInTheDocument();
    expect(screen.queryByText('Молоко')).not.toBeInTheDocument();
    expect(within(screen.getByText('Всего продуктов').parentElement as HTMLElement).getByText('0')).toBeInTheDocument();
  });

  it('помечает продукт как просроченный и обновляет счётчик', async () => {
    const user = userEvent.setup();
    renderApp();
    await signIn(user);
    await fillMilkForm(user, true, true, '2026-12-09');

    await user.click(screen.getByRole('button', { name: /Добавить продукт/ }));

    const product = await screen.findByText('Молоко');
    const productCard = product.closest('.product-card') as HTMLElement;
    expect(within(productCard).getByText('Просрочено на 1 день')).toBeInTheDocument();
    expectStat('Уже просрочено', '1');
  });

  it('переносит продукт из активного списка во вкладку съеденных', async () => {
    const user = userEvent.setup();
    renderApp();
    await signIn(user);
    await fillMilkForm(user, true, true);
    await user.click(screen.getByRole('button', { name: /Добавить продукт/ }));
    await screen.findByText('Молоко');

    await user.click(screen.getByRole('button', { name: 'Съедено' }));

    expect(screen.queryByText('Молоко')).not.toBeInTheDocument();
    expectStat('Всего продуктов', '0');
    await user.click(screen.getByRole('tab', { name: /Съедено/ }));
    const archivedProduct = await screen.findByText('Молоко');
    const archivedCard = archivedProduct.closest('.product-card') as HTMLElement;
    expect(within(archivedCard).getByText('Съедено')).toBeInTheDocument();
    expect(within(archivedCard).queryByRole('button', { name: 'Съедено' })).not.toBeInTheDocument();
  });

  it('сохраняет съеденный продукт в localStorage и восстанавливает его после монтирования', async () => {
    const user = userEvent.setup();
    renderApp();
    await signIn(user);
    await fillMilkForm(user, true, true);
    await user.click(screen.getByRole('button', { name: /Добавить продукт/ }));
    await screen.findByText('Молоко');
    await user.click(screen.getByRole('button', { name: 'Съедено' }));

    const savedProducts = JSON.parse(
      window.localStorage.getItem('eat-first:products:v1:user:%D0%B0%D0%BD%D0%BD%D0%B0') ?? '[]',
    ) as { name: string; status: string }[];
    expect(savedProducts).toHaveLength(1);
    expect(savedProducts[0]).toMatchObject({ name: 'Молоко', status: 'eaten' });

    cleanup();
    renderApp();
    await screen.findByRole('heading', { name: 'Что съесть в первую очередь?' });
    await user.click(screen.getByRole('tab', { name: /Съедено/ }));

    const restoredProduct = await screen.findByText('Молоко');
    const restoredCard = restoredProduct.closest('.product-card') as HTMLElement;
    expect(within(restoredCard).getByText('Съедено')).toBeInTheDocument();
  });
});
