"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { productPath } from "../../product-url";
import { Minus, Plus, Search, Trash2 } from "lucide-react";
import { useCatalogContinuation, useCatalogPage } from "../../catalog-page";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { Product, Storefront } from "../../types";
import { useGuestCart } from "../../cart";
import { useStoreAnalytics } from "../../analytics";
import "./muse.css";

type Panel = "Menu" | "Search" | "Your cart" | "My account" | "Delivery" | "Returns" | "Newsletter";
type OrderMode = "standard" | "preorder";

function Arrow() {
  return <i className="arrow" aria-hidden="true" />;
}

function CartReminders() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return <form onSubmit={async (event) => {
    event.preventDefault();
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/storefront/cart-contact", {
        method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: data.get("email"), consent: data.get("consent") === "on" }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      setStatus("Cart reminder preference saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save reminder preference.");
    } finally { setBusy(false); }
  }}>
    <label>Email for cart reminders<input name="email" type="email" required maxLength={254} /></label>
    <label><input name="consent" type="checkbox" required style={{ width: "auto" }} /> Email me if I leave items in this cart.</label>
    <button type="submit" disabled={busy}>Save preference</button>
    {status && <p role="status">{status}</p>}
  </form>;
}

function ProductPhoto({ product }: { product: Product }) {
  const style = {
    "--product-image": product.image.src ? `url(${JSON.stringify(product.image.src)})` : undefined,
    "--product-position": product.image.position,
    "--product-size": product.image.size,
  } as CSSProperties;

  return <div className="photo" role="img" aria-label={product.name} style={style} />;
}

export default function Muse({ store, slug, product: selectedProduct, initialCollection = "" }: {
  store: Storefront; slug: string; product?: Product; initialCollection?: string;
}) {
  const router = useRouter();
  const [collection, setCollection] = useState(initialCollection);
  const [visibleCount, setVisibleCount] = useState(12);
  const [cartPulse, setCartPulse] = useState(0);
  const [searchPage, setSearchPage] = useState(1);
  const [searchPreview, setSearchPreview] = useState<string>();
  const searchBackdropPress = useRef(false);
  const [panel, setPanel] = useState<Panel>();
  const [query, setQuery] = useState("");
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const { analytics, consent, updateConsent } = useStoreAnalytics();
  const paginated = Boolean(store.catalogPage);
  const categoryFilter = store.catalogPage?.canFilter && store.categories.includes(collection) ? collection : "";
  const browsing = useCatalogPage(paginated && Boolean(categoryFilter), 1, categoryFilter);
  const firstPage = categoryFilter ? browsing?.data?.catalogPage : store.catalogPage;
  const continuation = useCatalogContinuation(collection, categoryFilter, firstPage);
  const { load: loadNextPage } = continuation;
  const loadMoreRef = useRef<HTMLButtonElement>(null);
  const search = query.trim();
  const readySearch = panel === "Search" && Boolean(search) && debouncedSearch === search;
  const searching = useCatalogPage(paginated && readySearch, searchPage, categoryFilter, debouncedSearch);
  const localMatches = readySearch && !paginated ? store.products.filter(({ name, category, brand }) =>
    `${name} ${category} ${brand}`.toLowerCase().includes(search.toLowerCase()),
  ) : [];
  const matches = paginated ? searching?.data?.products ?? [] : localMatches;
  const resultCount = paginated ? searching?.data?.catalogPage?.total ?? searching?.data?.products.length : localMatches.length;
  const firstProducts = categoryFilter ? browsing?.data?.products ?? [] : store.products;
  const pageProducts = [...new Map([...firstProducts, ...continuation.products].map((product) => [product.id, product])).values()];

  const { cart, change, error: cartError, busy: cartBusy } = useGuestCart(slug, store.products, analytics.cartSession);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cartRef = useRef<HTMLDialogElement>(null);
  const cartCloseRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const categories = paginated
    ? [...(store.catalogPage?.restricted ? [] : ["Shop all"]), ...(store.catalogPage?.canFilter ? store.categories : [])]
    : ["Shop all", ...store.categories, "Offers"];
  const currency = new Intl.NumberFormat(store.locale, {
    style: "currency",
    currency: store.currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
  const cartCount = cart.items.reduce((total, line) => total + line.quantity, 0);
  const listedProducts = collection === "Wishlist"
    ? wishlist.map((product) => pageProducts.find(({ id }) => id === product.id) ?? product)
    : pageProducts.filter((product) => {
    switch (collection) {
      case "":
      case "Shop all":
        return true;
      case "Offers":
        return Boolean(product.originalPrice);
      default:
        return product.category === collection;
    }
  });

  const hasMoreProducts = paginated ? continuation.hasMore : listedProducts.length > visibleCount;
  const loadingFirstPage = Boolean(paginated && categoryFilter && !browsing);
  const loadMore = useCallback(() => {
    if (paginated) void loadNextPage();
    else setVisibleCount((count) => count + 12);
  }, [paginated, loadNextPage]);

  useEffect(() => {
    const button = loadMoreRef.current;
    if (!button || selectedProduct || !hasMoreProducts || (paginated && collection === "Offers") || continuation.loading || continuation.error || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer.disconnect(); loadMore(); }
    }, { rootMargin: "0px 0px 240px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMoreProducts, continuation.loading, continuation.error, loadMore, visibleCount, selectedProduct, panel, paginated, collection]);

  useEffect(() => {
    const dialog = dialogRef.current;
    const drawer = cartRef.current;
    if (!dialog || !drawer) return;
    if (panel === "Your cart") {
      if (dialog.open) dialog.close();
      if (!drawer.open) drawer.showModal();
    } else {
      if (drawer.open) drawer.close();
      if (panel && !dialog.open) dialog.showModal();
      if (!panel && dialog.open) dialog.close();
    }
    if (panel === "Search") searchRef.current?.focus();
  }, [panel]);

  useEffect(() => {
    if (panel !== "Search" || !search) return;
    const timer = window.setTimeout(() => { setDebouncedSearch(search); setSearchPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [panel, search]);

  const recordedSearch = useRef("");
  useEffect(() => {
    if (!readySearch || resultCount === undefined || recordedSearch.current === debouncedSearch) return;
    const timer = window.setTimeout(() => {
      recordedSearch.current = debouncedSearch;
      analytics.track({ type: "SEARCH", query: debouncedSearch, resultCount: Math.min(100000, resultCount) });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [analytics, readySearch, debouncedSearch, resultCount]);

  function showCollection(nextCollection = "") {
    if (selectedProduct) {
      router.push(nextCollection ? "/?" + new URLSearchParams({ collection: nextCollection }) : "/");
      setPanel(undefined);
      return;
    }
    analytics.track({ type: "PAGE_VIEW" });
    if (store.categories.includes(nextCollection)) analytics.track({ type: "CATEGORY_VIEW", category: nextCollection });
    setCollection(nextCollection);
    setVisibleCount(12);
    setPanel(undefined);
    window.scrollTo(0, 0);
  }

  function trackSearchSelection(product: Product) {
    if (readySearch) {
      if (resultCount !== undefined && recordedSearch.current !== debouncedSearch) {
        recordedSearch.current = debouncedSearch;
        analytics.track({ type: "SEARCH", query: debouncedSearch, resultCount: Math.min(100000, resultCount) });
      }
      analytics.track({ type: "SEARCH_RESULT_CLICK", productId: product.id, query: debouncedSearch });
    }
    setPanel(undefined);
  }

  const viewedProduct = useRef<string>(undefined);
  useEffect(() => {
    if (!selectedProduct || viewedProduct.current === selectedProduct.id) return;
    viewedProduct.current = selectedProduct.id;
    analytics.track({ type: "PRODUCT_VIEW", productId: selectedProduct.id });
  }, [analytics, selectedProduct]);

  function showSearch() {
    recordedSearch.current = "";
    setQuery("");
    setDebouncedSearch("");
    setSearchPage(1);
    setSearchPreview(undefined);
    setPanel("Search");
  }

  function toggleWishlist(product: Product) {
    analytics.track({ type: wishlist.some(({ id }) => id === product.id) ? "REMOVE_FROM_WISHLIST" : "ADD_TO_WISHLIST", productId: product.id });
    setWishlist((previous) =>
      previous.some(({ id }) => id === product.id)
        ? previous.filter(({ id }) => id !== product.id)
        : [...previous, product],
    );
  }

  function changeQuantity(product: Pick<Product, "id" | "name" | "price" | "image">, mode: OrderMode, delta: number) {
    void change(product, mode === "preorder" ? "PRE_ORDER" : "STANDARD", delta).then((added) => {
      if (added) setCartPulse((pulse) => pulse + 1);
    });
    setPanel("Your cart");
  }

  function categoryButtons(items: string[]) {
    return items.map((category) => (
      <button className="item" key={category} onClick={() => showCollection(category)}>
        {category}
      </button>
    ));
  }

  function price(product: Product) {
    return (
      <div className="price">
        {product.originalPrice && <del>{currency.format(product.originalPrice)}</del>}
        <b>{currency.format(product.price)}</b>{" "}
        {product.originalPrice && (
          <mark>{Math.round(100 - 100 * product.price / product.originalPrice)}% OFF</mark>
        )}
      </div>
    );
  }

  function purchaseButtons(product: Product) {
    return (
      <>
        <button disabled={cartBusy || store.catalogPage?.canBuy === false || (product.trackInventory && product.stock === 0)} className="buy" onClick={() => changeQuantity(product, "standard", 1)}>{product.trackInventory && product.stock === 0 ? "Sold out" : store.catalogPage?.canBuy === false ? "Ordering unavailable" : "+ Add to cart"}</button>
        {store.preorder.notice && <button disabled={cartBusy || store.catalogPage?.canBuy === false || (product.trackInventory && product.stock === 0)} className="buy pre" onClick={() => changeQuantity(product, "preorder", 1)}>Pre-order</button>}
      </>
    );
  }

  function wishlistButton(product: Product, detailed = false) {
    const saved = wishlist.some(({ id }) => id === product.id);
    return (
      <button
        className={detailed ? "buy outline" : "heart"}
        aria-label={`Toggle wishlist for ${product.name}`}
        aria-pressed={saved}
        onClick={() => toggleWishlist(product)}
      >
        {saved ? "♥" : "♡"}{detailed && " Wishlist"}
      </button>
    );
  }

  function panelContent() {
    switch (panel) {
      case "Menu":
        return (
          <>
            {categoryButtons([...categories, "Wishlist"])}
            <button className="item" onClick={() => setPanel("My account")}>Account</button>
          </>
        );
      case "Search":
        return <>
          <div className="muse-search-field">
            <input ref={searchRef} type="search" aria-label="Search products, brands or categories"
              placeholder="Search products, brands or categories" value={query} maxLength={100}
              onChange={(event) => { setQuery(event.currentTarget.value); setSearchPreview(undefined); }} />
          </div>
          <div className="muse-search-results">
            {!search && <p className="muse-search-message">Type a product, brand or category to see results.</p>}
            {search && (!readySearch || (paginated && !searching)) && <p className="muse-search-message" role="status">Searching…</p>}
            {searching?.error && <p className="muse-search-message" role="alert">{searching.error}</p>}
            {readySearch && resultCount === 0 && <p className="muse-search-message" role="status">No products found for “{search}”.</p>}
            {matches.length > 0 && <ul aria-label="Search results">
              {matches.map((product) => <li key={product.id}>
                <button type="button" className="muse-search-result" aria-expanded={searchPreview === product.id}
                  onClick={() => setSearchPreview((current) => current === product.id ? undefined : product.id)}>
                  <ProductPhoto product={product} />
                  <span><strong>{product.name}</strong><small>{product.brand || product.category}</small></span>
                  <span className="muse-search-price"><strong>{currency.format(product.price)}</strong>
                    {product.trackInventory && product.stock !== undefined && <small className={product.stock > 0 ? "muse-in-stock" : "muse-sold-out"}>
                      {product.stock > 0 ? "In stock" : "Sold out"}
                    </small>}
                  </span>
                </button>
                {searchPreview === product.id && <div className="muse-search-preview">
                  <Link href={productPath(product)} prefetch={false} onNavigate={() => trackSearchSelection(product)}>View product <span aria-hidden="true">→</span></Link>
                </div>}
              </li>)}
            </ul>}
            {!!searching?.data?.catalogPage && searching.data.catalogPage.totalPages > 1 && <div className="muse-search-pagination">
              <button disabled={searchPage <= 1} onClick={() => setSearchPage((page) => page - 1)}>Previous</button>
              <span>Page {searchPage} of {searching.data.catalogPage.totalPages}</span>
              <button disabled={searchPage >= searching.data.catalogPage.totalPages} onClick={() => setSearchPage((page) => page + 1)}>Next</button>
            </div>}
          </div>
        </>;
      case "Delivery":
        return store.policies.delivery;
      case "Returns":
        return store.policies.returns;
      case "Newsletter":
        return "Preview only. No address was saved or subscribed.";
      case "My account":
        return (
          <>
            Guest preview · Sign-in and order history are offline.
            {categoryButtons(["Wishlist"])}
            <button className="item" onClick={() => { analytics.track({ type: "VIEW_CART" }); setPanel("Your cart"); }}>View cart</button>
          </>
        );
    }
  }

  return (
    <div className="muse" style={{ "--wine": store.branding?.primary, "--store-accent": store.branding?.accent } as React.CSSProperties}>
      {store.preorder.notice && <button className="notice" onClick={() => setPanel("Delivery")}>{store.preorder.notice}　<Arrow /></button>}
      <header>
        <div className="header-start">
          <button className="header-menu" onClick={() => setPanel("Menu")}>Menu <Arrow /></button>
          <button className="desktop header-search" onClick={showSearch}>Search</button>
        </div>
        <button className="logo" aria-label={`${store.name} home`} onClick={() => showCollection()}>
          {store.branding?.logo ? (
            /* Store logos are supplied by merchants and rendered directly without fetching them server-side. */
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.branding.logo} alt={store.name} className="store-logo" />
          ) : <>{store.wordmark.text}{store.wordmark.accent && <span>{store.wordmark.accent}</span>}</>}
        </button>
        <div className="actions">
          <button className="desktop header-action" onClick={() => showCollection("Wishlist")}>Wishlist
            {wishlist.length > 0 && <span className="count">{wishlist.length}</span>}
          </button>
          <button className="desktop" onClick={() => setPanel("My account")}>Account</button>
          <button className="header-action" aria-label={`Open cart, ${cartCount} items`} onClick={() => { analytics.track({ type: "VIEW_CART" }); setPanel("Your cart"); }}>
            <svg aria-hidden="true" width="22" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M1 3h3l3 13h13l2-9H5" />
              <circle cx="9" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
            </svg>{" "}
            <span key={cartPulse} className={cartPulse ? "count cart-bubble" : "count"}>{cartCount}</span>
          </button>
        </div>
        <button className="header-search-mobile" type="button" onClick={showSearch}>
          <Search size={18} aria-hidden="true" /> <span>Search products</span>
        </button>
      </header>
      <nav aria-label="Product categories">{categoryButtons(categories)}</nav>
      <main>
        {store.catalogUnavailable && <p className="stock" role="status">Live stock is temporarily unavailable. Please try again shortly.</p>}
        {selectedProduct ? (
          <section className="product-detail-section">
            <button onClick={() => showCollection(collection)}>← {collection || "Home"}</button>
            {"　/　"}
            <button onClick={() => showCollection(selectedProduct.category)}>{selectedProduct.category}</button>
            <div className="detail">
              <ProductPhoto product={selectedProduct} />
              <div>
                <small>{[selectedProduct.brand, selectedProduct.category].filter(Boolean).join(" · ")}</small>
                <h1>{selectedProduct.name}</h1>
                {price(selectedProduct)}
                <p className="stock">●　{selectedProduct.trackInventory && selectedProduct.stock === 0 ? "Out of stock" : "In stock"}</p>
                {store.preorder.notice && `${store.preorder.notice}.`}
                {purchaseButtons(selectedProduct)}
                {wishlistButton(selectedProduct, true)}
                {selectedProduct.description && <p className="product-description">{selectedProduct.description}</p>}
                <div className="product-authenticity">
                  <svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d="M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Z" /><path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <div><strong>100% Authentic</strong><span>Our store’s authenticity promise.</span></div>
                </div>
                <details open>
                  <summary>Product details</summary>
                  <dl className="product-specs">
                    {selectedProduct.brand && <div><dt>Brand</dt><dd>{selectedProduct.brand}</dd></div>}
                    <div><dt>Category</dt><dd>{selectedProduct.category}</dd></div>
                    {selectedProduct.size && <div><dt>Size</dt><dd>{selectedProduct.size}</dd></div>}
                  </dl>
                </details>
                <details><summary>Shipping &amp; returns</summary><p>{store.policies.delivery}</p><p>{store.policies.returns}</p></details>
              </div>
            </div>
          </section>
        ) : (
          <>
            {!collection && (
              <div className="hero" style={{ "--hero-image": `url(${JSON.stringify(store.hero.image)})` } as CSSProperties}>
                <div>
                  <h1>{store.hero.title}{store.hero.emphasis && <><br /><i>{store.hero.emphasis}</i></>}</h1>
                  {store.hero.caption && <p className="hero-caption">{store.hero.caption}</p>}
                  <button className="link" onClick={() => showCollection(store.hero.category)}>
                    {store.branding?.cta || `Shop ${store.hero.category.toLowerCase()}`} <b><Arrow /></b>
                  </button>
                </div>
              </div>
            )}
            <section>
              <div className="row">
                <h2>{collection || store.featuredHeading}</h2>
                <button onClick={() => setPanel("Menu")}>Categories <Arrow /></button>
              </div>
              <div className="grid">
                {(paginated || collection === "Wishlist" ? listedProducts : listedProducts.slice(0, visibleCount)).map((product) => (
                  <article key={product.id} className="catalog-product-card">
                    <Link className="catalog-product-photo" aria-label={`View ${product.name}`} href={productPath(product)} prefetch={false}>
                      <ProductPhoto product={product} />
                    </Link>
                    {wishlistButton(product)}
                    <small>{product.category}</small>
                    <Link className="name" href={productPath(product)} prefetch={false}>{product.name}</Link>
                    {price(product)}
                    {purchaseButtons(product)}
                  </article>
                ))}
                {(continuation.loading || loadingFirstPage) && Array.from({ length: 4 }, (_, index) => (
                  <div className="catalog-skeleton" key={`loading-${index}`} aria-hidden="true">
                    <div /><span /><span /><span />
                  </div>
                ))}
              </div>
              {(continuation.loading || loadingFirstPage) && <p className="cart-sr-only" role="status">Loading products…</p>}
              {browsing?.error && <p role="alert">{browsing.error}</p>}
              {continuation.error && <p role="alert">{continuation.error}</p>}
              {!listedProducts.length && !loadingFirstPage && !browsing?.error && <p className="catalog-empty">
                {collection === "Wishlist" ? "Tap a heart to save a product." : "No products found."}
              </p>}
              {hasMoreProducts && collection !== "Wishlist" && <div className="catalog-load-more">
                <button ref={loadMoreRef} type="button" className="link" disabled={continuation.loading} onClick={loadMore}>
                  {continuation.loading ? "Loading…" : continuation.error ? "Retry loading products" : "Load more products"}
                </button>
              </div>}
            </section>
          </>
        )}
      </main>
      <aside>
        <div>
          <h2>The beauty letter.</h2>
          <p>Get first look at new arrivals, restocks and offers.</p>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          event.currentTarget.reset();
          setPanel("Newsletter");
        }}>
          <input required type="email" placeholder="Your email address" aria-label="Email address" />
          <button className="link">Subscribe <Arrow /></button>
        </form>
      </aside>
      <footer>
        <div>
          <h3>Shop</h3>
          <button onClick={() => showCollection("Shop all")}>All products</button>
          <button onClick={() => showCollection("Offers")}>Offers</button>
          <button onClick={() => showCollection("Wishlist")}>Wishlist</button>
        </div>
        <div>
          <h3>Help</h3>
          <button onClick={() => setPanel("Delivery")}>Delivery</button>
          <button onClick={() => setPanel("Returns")}>Returns &amp; refunds</button>
          <button onClick={() => setPanel("My account")}>My orders</button>
        </div>
        {!!store.contacts?.length && <div className="store-contact">
          <h3>Contact</h3>
          <ul>
            {store.contacts.map(({ id, kind, label, value }) => {
              const href = kind === "social" || kind === "link" ? value
                : kind === "phone" ? `tel:${value.replace(/[^+\d]/g, "")}`
                : kind === "email" ? `mailto:${value}` : undefined;
              return <li key={id}>
                {href ? <a href={href}>
                  {label}{kind === "phone" || kind === "email" ? `: ${value}` : ""}
                </a> : <><strong>{label}</strong><span>{value}</span></>}
              </li>;
            })}
          </ul>
        </div>}
        <div>
          <h3>{store.name}</h3>
          {store.branding?.description && <p>{store.branding.description}</p>}
          Powered by <b>feen</b>
          <button aria-pressed={consent} onClick={() => updateConsent(!consent)}>{consent ? "Turn off optional analytics" : "Allow optional analytics"}</button>
        </div>
      </footer>
      <nav className="mobile-nav" aria-label="Store shortcuts">
        <button onClick={() => showCollection("Shop all")}>Shop</button>
        <button onClick={showSearch}>Search</button>
        <button onClick={() => showCollection("Wishlist")}>Wishlist {wishlist.length || ""}</button>
        <button onClick={() => setPanel("My account")}>Account</button>
      </nav>
      <dialog ref={cartRef} className="cart-drawer" aria-labelledby="muse-cart-title"
        onClick={(event) => { if (event.target === event.currentTarget) setPanel(undefined); }}
        onCancel={(event) => { event.preventDefault(); setPanel(undefined); }}>
        <div className="cart-drawer-layout">
          <div className="cart-drawer-heading">
            <h2 id="muse-cart-title">Your cart <span key={cartPulse} className={cartPulse ? "cart-bubble" : undefined}>{cartCount} {cartCount === 1 ? "item" : "items"}</span></h2>
            <button ref={cartCloseRef} className="cart-close" aria-label="Close cart" onClick={() => setPanel(undefined)}>×</button>
          </div>
          <div className="cart-drawer-body">
            <span className="cart-sr-only" role="status">{cartBusy ? "Updating cart" : `${cartCount} ${cartCount === 1 ? "item" : "items"} in your cart`}</span>
            {cartError && <p className="cart-drawer-error" role="alert">{cartError}</p>}
            {cart.items.length === 0 ? <div className="cart-empty">
              <p>{cartBusy ? "Updating cart…" : "Your cart is empty."}</p>
              <button className="cart-continue" onClick={() => setPanel(undefined)}>Continue shopping</button>
            </div> : <ul className="cart-lines">
              {cart.items.map(({ productId, purchaseType, quantity, name, price, image, availability }) => {
                const product = { id: productId, name, price, image };
                const blocked = !!availability && availability !== "AVAILABLE";
                const increaseDisabled = blocked || quantity >= 20;
                const status = availability === "UNKNOWN" ? "Stock unavailable" : availability === "REMOVED" ? "Product no longer available" :
                  availability === "OUT_OF_STOCK" ? "Requested quantity is no longer available" :
                    purchaseType === "PRE_ORDER" ? ["Pre-order", store.preorder.dispatchDateLabel].filter(Boolean).join(" · ") : "";
                function update(delta: number | "remove") {
                  if (cartBusy) return;
                  if (delta === "remove" || (delta === -1 && quantity === 1)) cartCloseRef.current?.focus();
                  void change(product, purchaseType, delta).then((added) => { if (added) setCartPulse((pulse) => pulse + 1); });
                }

                return <li className="cart-line" key={`${productId}:${purchaseType}`}>
                  <div className="cart-thumb" aria-hidden="true" style={image.src ? { backgroundImage: `url(${JSON.stringify(image.src)})` } : undefined} />
                  <div className="cart-line-details">
                    <div className="cart-line-title"><h3>{name}</h3>{!blocked && <strong>{currency.format(price * quantity)}</strong>}</div>
                    {status && <p className={blocked ? "cart-stock cart-drawer-error" : "cart-stock"}>{status}</p>}
                    <div className="cart-line-actions">
                      <div className="cart-quantity" role="group" aria-label={`Quantity for ${name}`}>
                        <button aria-label={`Decrease quantity of ${name}`} aria-disabled={cartBusy} onClick={() => update(-1)}><Minus size={16} aria-hidden="true" /></button>
                        <span aria-label={`Quantity ${quantity}`}>{quantity}</span>
                        <button aria-label={`Increase quantity of ${name}`} aria-disabled={cartBusy || increaseDisabled}
                          onClick={() => { if (!increaseDisabled) update(1); }}><Plus size={16} aria-hidden="true" /></button>
                      </div>
                      <button className="cart-remove" aria-label={`Remove ${name}`} aria-disabled={cartBusy} onClick={() => update("remove")}><Trash2 size={17} aria-hidden="true" /></button>
                    </div>
                  </div>
                </li>;
              })}
            </ul>}
            {store.recoveryEmail && cart.items.length > 0 && <CartReminders />}
          </div>
          {cart.items.length > 0 && <div className="cart-drawer-summary">
            <div><span>Subtotal</span><strong>{currency.format(cart.subtotal)}</strong></div>
            {store.paymentMode && !cartBusy && !cartError && cart.items.every((item) =>
              item.purchaseType === "STANDARD" && (!item.availability || item.availability === "AVAILABLE"))
              ? <Link className="muse-checkout-link" href="/checkout">Continue to checkout</Link>
              : <p>{cartBusy ? "Updating cart…" : cartError ? "Resolve the cart error to continue." :
                store.paymentMode ? "Review unavailable or pre-order items before checkout." : "Online checkout is unavailable."}</p>}
          </div>}
        </div>
      </dialog>
      <dialog ref={dialogRef} className={panel === "Search" ? "muse-search-dialog" : undefined} aria-labelledby="muse-panel-title"
        onPointerDown={(event) => { searchBackdropPress.current = event.target === event.currentTarget; }}
        onPointerCancel={() => { searchBackdropPress.current = false; }}
        onClick={(event) => {
          if (panel === "Search" && searchBackdropPress.current && event.target === event.currentTarget) setPanel(undefined);
          searchBackdropPress.current = false;
        }}
        onCancel={(event) => {
        event.preventDefault();
        setPanel(undefined);
      }}>
        <div className={panel === "Search" ? "muse-search-shell" : undefined}>
          <div className="row">
            <h2 id="muse-panel-title">{panel}</h2>
            <button aria-label={panel === "Search" ? "Close search" : "Close"} onClick={() => setPanel(undefined)}>✕</button>
          </div>
          {panelContent()}
        </div>
      </dialog>
    </div>
  );
}
