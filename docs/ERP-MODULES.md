# RAZMERA ERP: بنية الوحدات (للمطوّرين والـ agents)

صفحة التشغيل: `erp.html` (جرّبيها بـ `erp.html?demo` أو `?demo&role=cashier|warehouse|accountant`). التصميم المرجعي: `erp-demo.html`.

## قواعد الشغل المتوازي (عشان مفيش تعارض)
1. كل وحدة = ملفين بس: `js/erp/modules/<id>.js` و `css/erp/<id>.css` (بادئة CSS: `.m-<id>`). متعدّلش أي ملف تاني.
2. الملفات المشتركة **مقفولة**: `js/erp/core.js`، `js/erp/shell.js`، `js/erp/demo-seed.js`، `css/erp.css`، `erp.html`، `_backend/firestore.rules`، الوحدات التانية. لو محتاج تغيير فيها، اطلب من صاحب الأساس.
3. الوحدات بتكلّم بعض عن طريق `ERP.api.<id>.<fn>` و `ERP.events` بس (العقود تحت). متستوردش ملف وحدة تانية.
4. Cache-bust: كل وحدة بتغيّر `?v=` بتاع ملفها في `erp.html` **ممنوع** (مشترك). بدل كده الأساس بيرفع الأرقام عند كل دفعة.
5. الاختبار: `erp.html?demo` (ذاكرة فقط) + emulator لو محتاج. متكتبش على Firestore الحي. القراءات قليلة: استخدم `ERP.data.list` (مخبّأ ٦٠ث) ولا تقرا كل الفواتير للتقارير، استخدم `ERP.stats`.

## واجهة الأساس (core.js)
- `ERP.register({id,title,perm,rail?,bar?,multi?,render(root,ctx)})`: bar ممكن تبقى مصفوفة `[{label,order,params,end}]`. `ctx.params` = params الزرار، `ctx.setTitle(t)`, `ctx.close()`.
- `ERP.open(id, params?, forceNew?)`: يفتح تاب.
- `ERP.can(perm)`, `ERP.canSeeCost()`, `ERP.canSeeProfit()`, `ERP.user {email,name,role}`.
- `ERP.data`: `list(col,{force,max,orderBy,where})`, `get`, `save(col,id|null,data)`, `remove`, `batch(ops)` (ops: `{op:'set'|'update'|'delete',col,id,data}`، والقيم `ERP.inc(n)` للزيادة الذرّية)، `nextNo(name)`.
- `ERP.stats.add(dayKey, {fields})`, `addProduct(dayKey,pid,qty,rev)`, `range(from,to)`. الحقول: salesCount, salesTotal, salesDiscount, pay_cash, pay_vodafone, pay_instapay, pay_other, returnsTotal, expensesTotal, purchasesTotal, ordersCount, ordersTotal، و`units_<pid>` / `rev_<pid>`.
- `ERP.ui`: `esc, num, money, date, dayKey, toast, modal, confirm`. كلاسات مشتركة في css/erp.css: `erp-page, erp-h, erp-card, erp-cards, erp-stat, erp-row, erp-btn(.primary), erp-table, erp-muted, erp-empty`.
- أحداث: `sale:saved`, `return:saved`, `purchase:saved`, `expense:saved`, `stock:changed`, `customer:saved`.

## الأدوار (core.js ROLES)
owner (كل حاجة) · cashier: dashboard, sales, returns, customers, shifts, orders.view · warehouse: inventory, purchases, suppliers, orders, cost.view · accountant: accounts, expenses, reports, purchases, suppliers, customers, cost.view, profit.view.
التكلفة (`costs/{productId}`) للمالك والمحاسب والمخزن. الربح للمالك والمحاسب. الكاشير مبيشوفش تكلفة: فاتورة البيع **متحملش تكلفة**؛ الربح بيتحسب وقت التقرير = كمية × `costs.avgCost`.

## الوحدات وعقودها
| id | الملف | الصلاحية | collections اللي بتملكها | العقد |
|---|---|---|---|---|
| sales | modules/sales.js | sales | sales, loyaltyLog(write) | شاشة الفاتورة (erp-demo.html). حفظ = batch واحد: `sales/{id}` برقم `nextNo('sales')` + خصم مخزون + stockMoves + `ERP.stats` + نقاط + cashTx. يطلق `sale:saved`. تستخدم `ERP.api.customers.pick`, `ERP.api.inventory.moveOps`, `ERP.api.marketing.applyCoupon`, `ERP.api.accounts.cashOp`. |
| returns | modules/returns.js | returns | salesReturns | مرتجع/تبديل من فاتورة. يرجّع المخزون عبر `inventory.moveOps` ويرد فلوس عبر `accounts.cashOp`. يطلق `return:saved`. |
| purchases | modules/purchases.js | purchases | purchases, purchaseOrders, costs(write) | فاتورة شراء/أمر شراء/مرتجع للمورد. بتزوّد المخزون وتحدّث `costs/{pid}.avgCost` (متوسط مرجّح). دفعات للمورد عبر `accounts.cashOp`. يطلق `purchase:saved`. |
| suppliers | modules/suppliers.js | suppliers | suppliers | ملف المورد وكشف حساب. يعرض `ERP.api.suppliers.pick(cb)`. |
| inventory | modules/inventory.js | inventory | products(edit), stockMoves, stocktakes | منتجات + مقاسات/ألوان (`variants:[{key,label,stock}]`) + وحدات + حد أدنى (`minStock`) + هالك + جرد + سجل حركة + باركود + تقييم. يعرض **`ERP.api.inventory.moveOps({productId,variant?,qty,type,ref})` ترجع مصفوفة ops** (تحديث stock بـ inc + مستند stockMoves) والباقي يضمّها في batch بتاعه. |
| customers | modules/customers.js | customers | customers, loyaltyLog | عملاء + نوع (`retail|wholesale`) + نقاط (١ لكل ١٠٠ ج.م) + وسوم + واتساب. يعرض `ERP.api.customers.pick(cb)`. |
| orders | modules/orders.js | orders | orders(update), shippers | طلبات الموقع ومراحلها ومناديب ورسوم محافظات وورقة تجهيز. |
| expenses | modules/expenses.js | expenses | vouchers | سند مصروفات/مقبوضات (`params.kind` = expense|receipt) مع تصنيف. تحرّك خزنة عبر `accounts.cashOp`. يطلق `expense:saved`. |
| accounts | modules/accounts.js | accounts | cashboxes, cashTx, salaries, monthCloses | خزن وتحويلات ومرتبات وربح/خسارة وإقفال. يعرض **`ERP.api.accounts.cashOp({box,amount,type,ref}) -> ops`**. |
| reports | modules/reports.js | reports | (قراءة) | مبيعات/أكتر مبيعًا/راكد/ربحية (profit.view)/مخزون/CSV. من dailyStats مش الفواتير. |
| marketing | modules/marketing.js | marketing | coupons, offers | كوبونات وعروض وقوايم واتساب. يعرض `ERP.api.marketing.applyCoupon(code, {lines,subtotal}) -> {ok,discount,msg}`. |
| shifts | modules/shifts.js | shifts | shifts | فتح/قفل وردية وجرد الخزنة (من admin.js القديم) + تقفيل اليوم. |
| settings | modules/settings.js | settings | erpSettings | `ERP.api.settings.get(name)`: priceLists, units, payMethods, points, deliveryFees, expenseCategories. |
| staff | modules/staff.js | staff | staff | **مبني** (المالك بس). |
| dashboard | modules/dashboard.js | dashboard | (قراءة) | **مبني** (أساسي). |

## نموذج البيانات (حقول متفق عليها)
- `products/{id}` (عام، موجود): name, price, oldPrice, stock, code, category, image, variants?, units?, minStock?, barcode?. **مفيش تكلفة هنا.**
- `costs/{productId}`: avgCost, lastCost.
- `sales/{id}`: no, lines:[{id,name,variant?,qty,unit,price,disc,total}], subtotal, discount, net, points, pay (cash|vodafone|instapay|split), split?, priceList, customerId?, customerName?, box, notes, shipper?, status, by, createdAt.
- `stockMoves/{id}`: productId, variant?, qty (+/-), type (sale|return|purchase|adjust|waste|stocktake), ref, by, createdAt.
- `customers/{id}`: name, phone, type (retail|wholesale), points, tags[], notes, totalSpent, lastPurchaseAt.
- `vouchers/{id}`: kind (expense|receipt), amount, category, box, notes, by, createdAt.
- `cashboxes/{id}`: name, balance (inc), kind. `cashTx/{id}`: box, amount (+/-), type, ref, createdAt.
- `dailyStats/{YYYY-MM-DD}`: انظر `ERP.stats`.

## الحدود
قراءات/كتابات Firestore المجانية: ٥٠ ألف قراءة و٢٠ ألف كتابة في اليوم. القاعدة: قراءة قايمة مرة وتخبيئها، كتابة بس عند الحفظ، التقارير من dailyStats.
