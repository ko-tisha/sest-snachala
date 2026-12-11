import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Paper,
  Select,
  Stack,
  Tabs,
  Text,
  TextInput,
  Title,
} from '@mantine/core';

type Category = 'Молочные' | 'Овощи/фрукты' | 'Мясо/рыба' | 'Бакалея' | 'Другое';
type Product = {
  id: string;
  name: string;
  category: Category;
  expiresOn: string;
  createdAt: string;
  status: 'active' | 'eaten';
};
type Filter = 'all' | 'urgent' | 'fresh' | 'eaten';
type ProductForm = { name: string; category: Category | null; expiresOn: string };
type Session = { username: string; normalizedUsername: string };
type LoadedProducts = {
  products: Product[];
  error: string | null;
  canSave: boolean;
  legacyProducts: Product[] | null;
};

const SESSION_KEY = 'eat-first:session:v1';
const LEGACY_PRODUCTS_KEY = 'eat-first:products:v1:local-demo';
const LEGACY_OWNER_KEY = 'eat-first:products:v1:legacy-owner';
const USER_PRODUCTS_PREFIX = 'eat-first:products:v1:user:';
const categories: { value: Category; label: string; emoji: string }[] = [
  { value: 'Молочные', label: 'Молочные', emoji: '🥛' },
  { value: 'Овощи/фрукты', label: 'Овощи и фрукты', emoji: '🥑' },
  { value: 'Мясо/рыба', label: 'Мясо и рыба', emoji: '🐟' },
  { value: 'Бакалея', label: 'Бакалея', emoji: '🥫' },
  { value: 'Другое', label: 'Другое', emoji: '🍽️' },
];
const initialForm: ProductForm = { name: '', category: null, expiresOn: '' };

function dayNumber(date: Date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
}

function daysUntil(dateString: string) {
  const [year, month, day] = dateString.split('-').map(Number);
  const expiry = Date.UTC(year, month - 1, day) / 86_400_000;
  return expiry - dayNumber(new Date());
}

function pluralDays(value: number) {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 14) return 'дней';
  const mod10 = value % 10;
  if (mod10 === 1) return 'день';
  if (mod10 >= 2 && mod10 <= 4) return 'дня';
  return 'дней';
}

function pluralProducts(value: number) {
  const mod100 = value % 100;
  if (mod100 >= 11 && mod100 <= 14) return 'продуктов';
  const mod10 = value % 10;
  if (mod10 === 1) return 'продукт';
  if (mod10 >= 2 && mod10 <= 4) return 'продукта';
  return 'продуктов';
}

function expiryLabel(days: number) {
  if (days < 0) return `Просрочено на ${Math.abs(days)} ${pluralDays(Math.abs(days))}`;
  if (days === 0) return 'Истекает сегодня';
  if (days === 1) return 'Истекает завтра';
  return `Осталось ${days} ${pluralDays(days)}`;
}

function categoryEmoji(category: Category) {
  return categories.find((item) => item.value === category)?.emoji ?? '🍽️';
}

function normalizeUsername(username: string) {
  return username.trim().toLocaleLowerCase('ru-RU');
}

function productsKey(normalizedUsername: string) {
  return `${USER_PRODUCTS_PREFIX}${encodeURIComponent(normalizedUsername)}`;
}

function isValidDateString(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isCategory(value: unknown): value is Category {
  return categories.some((category) => category.value === value);
}

function parseProducts(raw: string): { products: Product[]; error: string | null } {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { products: [], error: 'Сохранённый список повреждён. Исходные данные оставлены без изменений.' };

    const products: Product[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') {
        return { products, error: 'Часть сохранённого списка повреждена. Исходные данные оставлены без изменений.' };
      }
      const candidate = item as Partial<Product>;
      const validDate = typeof candidate.expiresOn === 'string' && isValidDateString(candidate.expiresOn);
      if (typeof candidate.id !== 'string' || !candidate.id
        || typeof candidate.name !== 'string' || !candidate.name.trim()
        || !isCategory(candidate.category)
        || !validDate
        || (candidate.status !== 'active' && candidate.status !== 'eaten')) {
        return { products, error: 'Часть сохранённого списка повреждена. Исходные данные оставлены без изменений.' };
      }
      products.push({
        id: candidate.id,
        name: candidate.name,
        category: candidate.category,
        expiresOn: candidate.expiresOn as string,
        createdAt: typeof candidate.createdAt === 'string' ? candidate.createdAt : new Date(0).toISOString(),
        status: candidate.status,
      });
    }
    return { products, error: null };
  } catch {
    return { products: [], error: 'Не удалось прочитать сохранённый список. Исходные данные оставлены без изменений.' };
  }
}

function readSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return { session: null as Session | null, error: null as string | null };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof (parsed as { username?: unknown }).username !== 'string') {
      return { session: null, error: 'Не удалось прочитать сохранённый вход. Войдите ещё раз.' };
    }
    const username = (parsed as { username: string }).username.trim();
    if (!username) return { session: null, error: 'Не удалось прочитать сохранённый вход. Войдите ещё раз.' };
    return { session: { username, normalizedUsername: normalizeUsername(username) }, error: null };
  } catch {
    return { session: null, error: 'Хранилище браузера недоступно. Вход будет действовать до закрытия страницы.' };
  }
}

function loadProducts(username: string): LoadedProducts {
  const key = productsKey(username);
  try {
    const saved = window.localStorage.getItem(key);
    let products: Product[] = [];
    if (saved !== null) {
      const parsed = parseProducts(saved);
      if (parsed.error) return { ...parsed, canSave: false, legacyProducts: null };
      products = parsed.products;
    }

    const legacy = window.localStorage.getItem(LEGACY_PRODUCTS_KEY);
    if (legacy === null) return { products, error: null, canSave: true, legacyProducts: null };
    const owner = window.localStorage.getItem(LEGACY_OWNER_KEY);
    if (owner && owner !== username) return { products, error: null, canSave: true, legacyProducts: null };

    const parsedLegacy = parseProducts(legacy);
    if (parsedLegacy.error) {
      return { products, error: parsedLegacy.error, canSave: saved !== null, legacyProducts: null };
    }

    // The old first-stage migration already assigned this list to this profile.
    // Keep its source as a backup and do not ask to import it again.
    const wasImported = owner === username && saved !== null
      && parsedLegacy.products.every((legacyProduct) => products.some((product) => product.id === legacyProduct.id));
    return {
      products,
      error: null,
      canSave: true,
      legacyProducts: wasImported ? null : parsedLegacy.products,
    };
  } catch {
    return {
      products: [],
      error: 'Не удалось получить доступ к localStorage. Изменения не будут сохранены после перезагрузки.',
      canSave: false,
      legacyProducts: null,
    };
  }
}

function LoginScreen({
  onLogin,
  storageMessage,
}: {
  onLogin: (username: string, password: string) => void;
  storageMessage: string | null;
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (!username.trim()) nextErrors.username = 'Введите имя пользователя';
    if (!password.trim()) nextErrors.password = 'Введите пароль';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length === 0) onLogin(username.trim(), password);
  }

  return (
    <div className="app-shell login-shell">
      <Container size={1240} className="page-container login-container">
        <header className="topbar">
          <a className="brand" href="#login" aria-label="Съесть сначала">
            <span className="brand-mark" aria-hidden="true">🌿</span>
            <span>Съесть сначала</span>
          </a>
        </header>
        <main className="login-main">
          <Paper component="form" onSubmit={submit} noValidate className="login-panel" radius="xl">
            <div className="login-emblem" aria-hidden="true">🥬</div>
            <Text className="eyebrow">ВАШ ДОМАШНИЙ СПИСОК</Text>
            <Title order={1}>С возвращением</Title>
            <Text className="login-copy">Войдите, чтобы следить за свежестью продуктов</Text>
            {storageMessage && <Alert color="yellow" title="Хранилище недоступно" className="login-alert">{storageMessage}</Alert>}
            <Stack gap="md" className="login-fields">
              <TextInput
                label="Имя пользователя"
                placeholder="Например, Анна"
                autoComplete="username"
                required
                value={username}
                error={errors.username}
                onChange={(event) => {
                  setUsername(event.currentTarget.value);
                  if (event.currentTarget.value.trim()) setErrors((current) => ({ ...current, username: undefined }));
                }}
              />
              <TextInput
                label="Пароль"
                type="password"
                placeholder="Введите пароль"
                autoComplete="current-password"
                required
                value={password}
                error={errors.password}
                onChange={(event) => {
                  setPassword(event.currentTarget.value);
                  if (event.currentTarget.value.trim()) setErrors((current) => ({ ...current, password: undefined }));
                }}
              />
              <Button type="submit" className="login-button" fullWidth>Войти <span aria-hidden="true">→</span></Button>
            </Stack>
            <div className="demo-notice"><span aria-hidden="true">ℹ️</span> Демо-вход: подойдут любое имя и пароль. Аккаунт не защищён — не вводите настоящие пароли и личные данные.</div>
          </Paper>
        </main>
        <footer className="footer"><span>🌱</span> Меньше забытых продуктов — больше заботы о себе</footer>
      </Container>
    </div>
  );
}

export default function App() {
  const [authAtStart] = useState(readSession);
  const [session, setSession] = useState<Session | null>(authAtStart.session);
  const [authMessage, setAuthMessage] = useState<string | null>(authAtStart.error);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsReady, setProductsReady] = useState(false);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [canSaveProducts, setCanSaveProducts] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [pendingLegacyProducts, setPendingLegacyProducts] = useState<Product[] | null>(null);
  const [legacyImportDismissed, setLegacyImportDismissed] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [form, setForm] = useState<ProductForm>(initialForm);
  const [errors, setErrors] = useState<{ name?: string; category?: string; expiresOn?: string }>({});

  useEffect(() => {
    if (!session) {
      setProducts([]);
      setProductsReady(false);
      setLoadedFor(null);
      setCanSaveProducts(true);
      setStorageError(null);
      setPendingLegacyProducts(null);
      setLegacyImportDismissed(false);
      return;
    }
    const key = productsKey(session.normalizedUsername);
    const result = loadProducts(session.normalizedUsername);
    setProducts(result.products);
    setProductsReady(true);
    setLoadedFor(key);
    setCanSaveProducts(result.canSave);
    setStorageError(result.error);
    setPendingLegacyProducts(result.legacyProducts);
    setLegacyImportDismissed(false);
  }, [session]);

  useEffect(() => {
    if (!session || !productsReady || loadedFor !== productsKey(session.normalizedUsername) || !canSaveProducts) return;
    if (pendingLegacyProducts && products.length === 0) return;
    try {
      window.localStorage.setItem(productsKey(session.normalizedUsername), JSON.stringify(products));
      setStorageError(null);
    } catch {
      setStorageError('Не удалось сохранить список в localStorage. Проверьте настройки браузера.');
    }
  }, [products, session, productsReady, loadedFor, canSaveProducts, pendingLegacyProducts]);

  function importLegacyProducts() {
    if (!session || !pendingLegacyProducts) return;
    const key = productsKey(session.normalizedUsername);

    try {
      const currentRaw = window.localStorage.getItem(key);
      const current = currentRaw === null ? { products: [], error: null } : parseProducts(currentRaw);
      if (current.error) {
        setStorageError(current.error);
        setCanSaveProducts(false);
        return;
      }

      const legacyRaw = window.localStorage.getItem(LEGACY_PRODUCTS_KEY);
      const owner = window.localStorage.getItem(LEGACY_OWNER_KEY);
      if (legacyRaw === null || (owner && owner !== session.normalizedUsername)) {
        setPendingLegacyProducts(null);
        return;
      }

      const legacy = parseProducts(legacyRaw);
      if (legacy.error) {
        setStorageError(legacy.error);
        return;
      }

      const currentIds = new Set(current.products.map((product) => product.id));
      const mergedProducts = [
        ...current.products,
        ...legacy.products.filter((product) => !currentIds.has(product.id)),
      ];
      window.localStorage.setItem(key, JSON.stringify(mergedProducts));
      if (!owner) window.localStorage.setItem(LEGACY_OWNER_KEY, session.normalizedUsername);

      setProducts(mergedProducts);
      setCanSaveProducts(true);
      setStorageError(null);
      setPendingLegacyProducts(null);
      setLegacyImportDismissed(false);
    } catch {
      setStorageError('Не удалось перенести старый список. Исходные данные не удалены — попробуйте ещё раз.');
    }
  }

  function login(username: string, password: string) {
    if (!username.trim() || !password.trim()) return;
    const nextSession: Session = { username: username.trim(), normalizedUsername: normalizeUsername(username) };
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify({ username: nextSession.username }));
      setAuthMessage(null);
    } catch {
      setAuthMessage('Вход выполнен только для этой открытой страницы: браузер не сохранил сессию.');
    }
    setFilter('all');
    setForm(initialForm);
    setErrors({});
    setLegacyImportDismissed(false);
    setSession(nextSession);
  }

  function logout() {
    try {
      window.localStorage.removeItem(SESSION_KEY);
      setAuthMessage(null);
    } catch {
      setAuthMessage('Не удалось удалить сохранённую сессию. Проверьте настройки хранилища браузера.');
    }
    setFilter('all');
    setForm(initialForm);
    setErrors({});
    setLegacyImportDismissed(false);
    setSession(null);
  }

  const activeProducts = useMemo(() => products.filter((product) => product.status === 'active'), [products]);
  const counts = useMemo(() => ({
    active: activeProducts.length,
    urgent: activeProducts.filter((product) => {
      const days = daysUntil(product.expiresOn);
      return days >= 0 && days <= 3;
    }).length,
    expired: activeProducts.filter((product) => daysUntil(product.expiresOn) < 0).length,
  }), [activeProducts]);

  const visibleProducts = useMemo(() => {
    const result = products.filter((product) => {
      const days = daysUntil(product.expiresOn);
      if (filter === 'eaten') return product.status === 'eaten';
      if (product.status !== 'active') return false;
      if (filter === 'urgent') return days <= 3;
      if (filter === 'fresh') return days > 3;
      return true;
    });
    return result.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn) || a.createdAt.localeCompare(b.createdAt));
  }, [products, filter]);

  function addProduct(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    const name = form.name.trim();
    if (!name) nextErrors.name = 'Введите название продукта';
    if (!form.category) nextErrors.category = 'Выберите категорию';
    if (!form.expiresOn) nextErrors.expiresOn = 'Укажите срок годности';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || !form.category || !form.expiresOn) return;

    const product: Product = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      name,
      category: form.category,
      expiresOn: form.expiresOn,
      createdAt: new Date().toISOString(),
      status: 'active',
    };
    setProducts((current) => [...current, product]);
    setForm(initialForm);
    setErrors({});
    setFilter('all');
  }

  function markEaten(id: string) {
    setProducts((current) => current.map((product) => product.id === id ? { ...product, status: 'eaten' } : product));
  }

  if (!session) return <LoginScreen onLogin={login} storageMessage={authMessage} />;

  const noProducts = products.length === 0;
  const filterEmptyText = filter === 'eaten' ? 'Здесь пока нет съеденных продуктов.' : 'Здесь пока пусто.';

  if (!productsReady || loadedFor !== productsKey(session.normalizedUsername)) {
    return (
      <div className="app-shell login-shell">
        <Container size={1240} className="page-container login-container">
          <header className="topbar">
            <a className="brand" href="#main"><span className="brand-mark" aria-hidden="true">🌿</span><span>Съесть сначала</span></a>
          </header>
          <main className="login-main"><Paper className="loading-panel" radius="xl"><Text>Загружаем список продуктов…</Text></Paper></main>
        </Container>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Container size={1240} className="page-container">
        <header className="topbar">
          <a className="brand" href="#main" aria-label="Съесть сначала — главная">
            <span className="brand-mark" aria-hidden="true">🌿</span>
            <span>Съесть сначала</span>
          </a>
          <div className="session-controls">
            <div className="profile-note"><span className="profile-dot" /> {session.username}</div>
            <Button variant="subtle" className="logout-button" onClick={logout}>Выйти</Button>
          </div>
        </header>

        <main id="main">
          <section className="intro">
            <div>
              <Text className="eyebrow">ПОРЯДОК В ХОЛОДИЛЬНИКЕ</Text>
              <Title order={1}>Что съесть в первую очередь?</Title>
              <Text className="intro-copy">Следите за сроками — меньше выбрасывайте</Text>
            </div>
            <div className="intro-illustration" aria-hidden="true">🥬</div>
          </section>

          <section className="stats-grid" aria-label="Сводка продуктов">
            <Paper className="stat-card stat-active" radius="xl">
              <span className="stat-icon" aria-hidden="true">🧺</span>
              <div><Text className="stat-label">Всего продуктов</Text><Text className="stat-value">{counts.active}</Text></div>
            </Paper>
            <Paper className="stat-card stat-urgent" radius="xl">
              <span className="stat-icon" aria-hidden="true">⏳</span>
              <div><Text className="stat-label">Скоро испортятся</Text><Text className="stat-value">{counts.urgent}</Text></div>
            </Paper>
            <Paper className="stat-card stat-expired" radius="xl">
              <span className="stat-icon" aria-hidden="true">📅</span>
              <div><Text className="stat-label">Уже просрочено</Text><Text className="stat-value">{counts.expired}</Text></div>
            </Paper>
          </section>

          {storageError && <Alert color="red" title="Проблема с сохранёнными данными" className="storage-alert">{storageError}</Alert>}

          {pendingLegacyProducts && !legacyImportDismissed && (
            <Alert color="yellow" title="Найден старый список" className="storage-alert">
              <Stack gap="xs">
                <Text>
                  В браузере найден старый список: {pendingLegacyProducts.length} {pluralProducts(pendingLegacyProducts.length)}.
                  Перенести его в профиль «{session.username}»? Исходный список останется без изменений.
                </Text>
                <div>
                  <Button size="xs" onClick={importLegacyProducts}>Перенести список</Button>
                  <Button size="xs" variant="default" ml="xs" onClick={() => setLegacyImportDismissed(true)}>Пока нет</Button>
                </div>
              </Stack>
            </Alert>
          )}

          <section className="workspace">
            <div className="list-column">
              <div className="list-heading">
                <div>
                  <Title order={2}>{filter === 'eaten' ? 'Уже съедено' : 'Мои продукты'}</Title>
                  <Text className="section-subtitle">Всё под контролем и на своих местах</Text>
                </div>
                <Badge className="list-count" variant="light" color="forest">{visibleProducts.length} {pluralProducts(visibleProducts.length)}</Badge>
              </div>

              <Tabs value={filter} onChange={(value) => setFilter((value as Filter) ?? 'all')} className="filters">
                <Tabs.List>
                  <Tabs.Tab value="all">Все <span className="tab-count">{counts.active}</span></Tabs.Tab>
                  <Tabs.Tab value="urgent">Срочно</Tabs.Tab>
                  <Tabs.Tab value="fresh">Свежие</Tabs.Tab>
                  <Tabs.Tab value="eaten">Съедено</Tabs.Tab>
                </Tabs.List>
              </Tabs>

              <Stack gap="md" className="product-list">
                {visibleProducts.map((product) => {
                  const days = daysUntil(product.expiresOn);
                  const tone = days < 0 ? 'danger' : days <= 3 ? 'warning' : 'fresh';
                  return (
                    <Card key={product.id} className={`product-card product-${tone}`} radius="lg" padding="md">
                      <div className="product-emoji" aria-hidden="true">{categoryEmoji(product.category)}</div>
                      <div className="product-info">
                        <Text className="product-name">{product.name}</Text>
                        <Text className="product-category">{product.category}</Text>
                      </div>
                      <Badge className={`expiry-badge badge-${tone}`} variant="light">{product.status === 'eaten' ? 'Съедено' : expiryLabel(days)}</Badge>
                      {product.status === 'active' && (
                        <Button className="eaten-button" variant="subtle" size="sm" onClick={() => markEaten(product.id)}>
                          <span aria-hidden="true">✓</span> Съедено
                        </Button>
                      )}
                    </Card>
                  );
                })}
                {visibleProducts.length === 0 && (
                  <Paper className="empty-state" radius="xl">
                    <span className="empty-emoji" aria-hidden="true">{noProducts ? '🧺' : filter === 'eaten' ? '🍽️' : '✨'}</span>
                    <Title order={3}>{noProducts ? 'Пока ничего нет' : filterEmptyText}</Title>
                    <Text>{noProducts ? 'Добавьте первый продукт — и мы поможем следить за его свежестью.' : 'Попробуйте выбрать другой фильтр или добавьте продукт.'}</Text>
                  </Paper>
                )}
              </Stack>
            </div>

            <Paper component="form" onSubmit={addProduct} className="add-panel" radius="xl">
              <div className="form-heading">
                <span className="form-icon" aria-hidden="true">✳</span>
                <div>
                  <Title order={2}>Добавить продукт</Title>
                  <Text className="section-subtitle">Запишите, чтобы не забыть</Text>
                </div>
              </div>
              <Stack gap="md">
                <TextInput
                  label="Название продукта"
                  placeholder="Например, молоко"
                  value={form.name}
                  error={errors.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.currentTarget.value }))}
                  onBlur={() => form.name.trim() && setErrors((current) => ({ ...current, name: undefined }))}
                />
                <Select
                  label="Категория"
                  placeholder="Выберите категорию"
                  data={categories.map(({ value, label }) => ({ value, label }))}
                  value={form.category}
                  error={errors.category}
                  onChange={(value) => {
                    setForm((current) => ({ ...current, category: value as Category | null }));
                    if (value) setErrors((current) => ({ ...current, category: undefined }));
                  }}
                />
                <TextInput
                  label="Годен до"
                  type="date"
                  value={form.expiresOn}
                  error={errors.expiresOn}
                  onChange={(event) => {
                    setForm((current) => ({ ...current, expiresOn: event.currentTarget.value }));
                    if (event.currentTarget.value) setErrors((current) => ({ ...current, expiresOn: undefined }));
                  }}
                />
                <Button type="submit" className="add-button" fullWidth>Добавить продукт <span aria-hidden="true">＋</span></Button>
              </Stack>
              <div className="form-tip"><span aria-hidden="true">💡</span> Всё добавленное останется в этом браузере</div>
            </Paper>
          </section>
        </main>

        <footer className="footer"><span>🌱</span> Список пользователя «{session.username}» хранится в этом браузере</footer>
      </Container>
    </div>
  );
}
