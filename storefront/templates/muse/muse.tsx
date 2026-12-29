"use client";

import Link from "next/link";
import { useCatalogPage } from "../../catalog-page";
import { useEffect, useRef, useState, type CSSProperties } from "react";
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

export default function Muse({ store, slug }: { store: Storefront; slug: string }) {
  const [collection, setCollection] = useState("");
  const [selected, setSelectedProduct] = useState<Product>();
  const [productPage, setProductPage] = useState(1);
  const [searchPage, setSearchPage] = useState(1);
  const [panel, setPanel] = useState<Panel>();
  const [query, setQuery] = useState("");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [submittedSearch, setSubmittedSearch] = useState("");
  const { analytics, consent, updateConsent } = useStoreAnalytics();
  const paginated = Boolean(store.catalogPage);
  const categoryFilter = store.catalogPage?.canFilter && store.categories.includes(collection) ? collection : "";
  const browsing = useCatalogPage(paginated && (productPage !== 1 || Boolean(categoryFilter)), productPage, categoryFilter);
  const searching = useCatalogPage(paginated && (panel === "Search" || Boolean(selected)) && Boolean(submittedSearch), searchPage, categoryFilter, submittedSearch);
  const pageProducts = browsing?.data?.products ?? (productPage === 1 && !categoryFilter ? store.products : []);
  const pageInfo = browsing?.data?.catalogPage ?? store.catalogPage;
  const selectedProduct = searching?.data?.products.find(({ id }) => id === selected?.id) ??
    pageProducts.find(({ id }) => id === selected?.id) ?? selected;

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
  const listedProducts = pageProducts.filter((product) => {
    switch (collection) {
      case "":
      case "Shop all":
        return true;
      case "Offers":
        return Boolean(product.originalPrice);
      case "Wishlist":
        return wishlist.includes(product.id);
      default:
        return product.category === collection;
    }
  });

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

  const recordedSearch = useRef("");
  useEffect(() => {
    if (!paginated || !submittedSearch || !searching?.data || recordedSearch.current === submittedSearch) return;
    recordedSearch.current = submittedSearch;
    analytics.track({ type: "SEARCH", query: submittedSearch,
      resultCount: Math.min(100000, searching.data.catalogPage?.total ?? searching.data.products.length) });
  }, [analytics, paginated, searching, submittedSearch]);

  function showCollection(nextCollection = "") {
    analytics.track({ type: "PAGE_VIEW" });
    if (store.categories.includes(nextCollection)) analytics.track({ type: "CATEGORY_VIEW", category: nextCollection });
    setCollection(nextCollection);
    setProductPage(1);
    setSelectedProduct(undefined);
    setPanel(undefined);
    window.scrollTo(0, 0);
  }

  function showProduct(product: Product) {
    if (panel === "Search" && submittedSearch) analytics.track({ type: "SEARCH_RESULT_CLICK", productId: product.id, query: submittedSearch.slice(0, 100) });
    analytics.track({ type: "PRODUCT_VIEW", productId: product.id });
    setSelectedProduct(product);
    setPanel(undefined);
    window.scrollTo(0, 0);
  }

  function showSearch() {
    setQuery("");
    setSubmittedSearch("");
    setSearchPage(1);
    setPanel("Search");
  }

  function toggleWishlist(product: Product) {
    analytics.track({ type: wishlist.includes(product.id) ? "REMOVE_FROM_WISHLIST" : "ADD_TO_WISHLIST", productId: product.id });
    setWishlist((previous) =>
      previous.includes(product.id)
        ? previous.filter((id) => id !== product.id)
        : [...previous, product.id],
    );
  }

  function changeQuantity(product: Pick<Product, "id" | "name" | "price" | "image">, mode: OrderMode, delta: number) {
    void change(product, mode === "preorder" ? "PRE_ORDER" : "STANDARD", delta);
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
    const saved = wishlist.includes(product.id);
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
      case "Search": {
        const search = query.trim().toLowerCase();
        const localMatches = store.products.filter(({ name, category, brand }) =>
          `${name} ${category} ${brand}`.toLowerCase().includes(search),
        );
        const matches = paginated ? searching?.data?.products ?? [] : localMatches;
        return (
          <>
            <form className="search-form" onSubmit={(event) => {
              event.preventDefault();
              if (!search) return;
              recordedSearch.current = "";
              setSubmittedSearch(search.slice(0, 100));
              setSearchPage(1);
              if (!paginated) analytics.track({ type: "SEARCH", query: search.slice(0, 100), resultCount: matches.length });
            }}>
              <input
              ref={searchRef}
              type="search"
              aria-label="Search products, brands or categories"
              placeholder="Search products, brands or categories"
              value={query}
              onChange={(event) => { setQuery(event.currentTarget.value); setSubmittedSearch(""); }}
              />
              <button type="submit">Search</button>
            </form>
            {searching?.error && <p role="alert">{searching.error}</p>}
            {paginated && submittedSearch && !searching && <p role="status">Searching catalog…</p>}
            {matches.length ? matches.map((product) => (
              <button key={product.id} className="item" onClick={() => showProduct(product)}>
                {product.name} · {currency.format(product.price)}
              </button>
            )) : !paginated || searching?.data ? <p>No products found.</p> : null}
            {searching?.data?.catalogPage && <div className="row">
              <button disabled={searchPage <= 1} onClick={() => setSearchPage((page) => page - 1)}>Previous results</button>
              <button disabled={searchPage >= searching.data!.catalogPage!.totalPages} onClick={() => setSearchPage((page) => page + 1)}>Next results</button>
            </div>}
          </>
        );
      }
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
        <button onClick={() => setPanel("Menu")}>Menu <Arrow /></button>
        <button className="logo" aria-label={`${store.name} home`} onClick={() => showCollection()}>
          {store.branding?.logo ? (
            /* Store logos are supplied by merchants and rendered directly without fetching them server-side. */
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.branding.logo} alt={store.name} className="store-logo" />
          ) : <>{store.wordmark.text}{store.wordmark.accent && <span>{store.wordmark.accent}</span>}</>}
        </button>
        <div className="actions">
          <button onClick={showSearch}>Search</button>
          <button className="desktop" onClick={() => showCollection("Wishlist")}>Wishlist {wishlist.length || ""}</button>
          <button aria-label={`Open cart, ${cartCount} items`} onClick={() => { analytics.track({ type: "VIEW_CART" }); setPanel("Your cart"); }}>
            <svg aria-hidden="true" width="22" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M1 3h3l3 13h13l2-9H5" />
              <circle cx="9" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
            </svg>{" "}
            <span className="count">{cartCount}</span>
          </button>
        </div>
      </header>
      <nav aria-label="Product categories">{categoryButtons(categories)}</nav>
      <main>
        {store.catalogUnavailable && <p className="stock" role="status">Live stock is temporarily unavailable. Please try again shortly.</p>}
        {selectedProduct ? (
          <section>
            <button onClick={() => showCollection(collection)}>← {collection || "Home"}</button>
            {"　/　"}
            <button onClick={() => showCollection(selectedProduct.category)}>{selectedProduct.category}</button>
            <div className="detail">
              <ProductPhoto product={selectedProduct} />
              <div>
                <small>{selectedProduct.brand} · {selectedProduct.category}</small>
                <h2>{selectedProduct.name}</h2>
                {price(selectedProduct)}
                <p className="stock">●　{selectedProduct.trackInventory && selectedProduct.stock === 0 ? "Out of stock" : "In stock"}</p>
                {store.preorder.notice && `${store.preorder.notice}.`}
                {purchaseButtons(selectedProduct)}
                {wishlistButton(selectedProduct, true)}
                <small>About this product</small>
                <p>{selectedProduct.description}</p>
                <details>
                  <summary>Product details</summary>
                  Size · {selectedProduct.size}<br />
                  Brand · {selectedProduct.brand}<br />
                  Category · {selectedProduct.category}
                </details>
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
                {browsing?.error && <p role="alert">{browsing.error}</p>}
                {paginated && (productPage > 1 || categoryFilter) && !browsing && <p role="status">Loading products…</p>}
                {listedProducts.length ? listedProducts.map((product) => (
                  <article key={product.id}>
                    <button aria-label={`View ${product.name}`} onClick={() => showProduct(product)}>
                      <ProductPhoto product={product} />
                    </button>
                    {wishlistButton(product)}
                    <small>{product.brand}</small>
                    <button className="name" onClick={() => showProduct(product)}>{product.name}</button>
                    {price(product)}
                    {purchaseButtons(product)}
                  </article>
                )) : (collection === "Wishlist" ? "Tap a heart to save a product." : !paginated || browsing?.data ? "No products found." : null)}
              </div>
              {pageInfo && collection !== "Wishlist" && <div className="row">
                <button disabled={productPage <= 1} onClick={() => setProductPage((page) => page - 1)}>Previous page</button>
                <span>Page {productPage} of {Math.max(1, pageInfo.totalPages)}</span>
                <button disabled={productPage >= pageInfo.totalPages} onClick={() => setProductPage((page) => page + 1)}>Next page</button>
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
            <h2 id="muse-cart-title">Your cart <span>{cartCount} {cartCount === 1 ? "item" : "items"}</span></h2>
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
                  void change(product, purchaseType, delta);
                }

                return <li className="cart-line" key={`${productId}:${purchaseType}`}>
                  <div className="cart-thumb" aria-hidden="true" style={image.src ? { backgroundImage: `url(${JSON.stringify(image.src)})` } : undefined} />
                  <div className="cart-line-details">
                    <div className="cart-line-title"><h3>{name}</h3>{!blocked && <strong>{currency.format(price * quantity)}</strong>}</div>
                    {status && <p className={blocked ? "cart-stock cart-drawer-error" : "cart-stock"}>{status}</p>}
                    <div className="cart-line-actions">
                      <div className="cart-quantity" role="group" aria-label={`Quantity for ${name}`}>
                        <button aria-label={`Decrease quantity of ${name}`} aria-disabled={cartBusy} onClick={() => update(-1)}>−</button>
                        <span aria-label={`Quantity ${quantity}`}>{quantity}</span>
                        <button aria-label={`Increase quantity of ${name}`} aria-disabled={cartBusy || increaseDisabled}
                          onClick={() => { if (!increaseDisabled) update(1); }}>+</button>
                      </div>
                      <button className="cart-remove" aria-label={`Remove ${name}`} aria-disabled={cartBusy} onClick={() => update("remove")}>Remove</button>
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
      <dialog ref={dialogRef} aria-labelledby="muse-panel-title" onCancel={(event) => {
        event.preventDefault();
        setPanel(undefined);
      }}>
        <div className="row">
          <h2 id="muse-panel-title">{panel}</h2>
          <button aria-label="Close" onClick={() => setPanel(undefined)}>✕</button>
        </div>
        {panelContent()}
      </dialog>
    </div>
  );
}
