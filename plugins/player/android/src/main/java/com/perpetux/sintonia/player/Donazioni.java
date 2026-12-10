package com.perpetux.sintonia.player;

import android.app.Activity;
import android.content.Context;

import androidx.annotation.NonNull;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.ConsumeParams;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;

/**
 * Mance con Google Play Billing (solo nella versione del Play Store). Prodotti "a consumo": si possono ripetere.
 * Gli ID dei prodotti si creano in Play Console (Monetizza → Prodotti in-app) con gli stessi nomi.
 * Ogni acquisto viene consumato (cioè confermato a Google): senza conferma entro 3 giorni Google lo rimborsa.
 */
class Donazioni {
    static final String[] PRODOTTI = { "mancia_piccola", "mancia_grande" };

    interface Esito { void avvisa(JSObject o); }

    private final Context ctx;
    private final Esito esito;
    private BillingClient bc;
    private final Map<String, ProductDetails> dettagli = new HashMap<>();
    private final List<Runnable> inAttesa = new ArrayList<>();
    private boolean connetto;

    Donazioni(Context ctx, Esito esito) { this.ctx = ctx.getApplicationContext(); this.esito = esito; }

    private void avvisa(String e, String id) { avvisa(e, id, null); }
    private void avvisa(String e, String id, String ordine) {
        JSObject o = new JSObject();
        o.put("esito", e);
        if (id != null) o.put("id", id);
        if (ordine != null) o.put("ordine", ordine); // numero d'ordine di Google (GPA.…): per l'elenco dei sostenitori
        esito.avvisa(o);
    }

    private void connesso(Runnable r) {
        if (bc != null && bc.isReady()) { r.run(); return; }
        inAttesa.add(r);
        if (connetto) return;
        connetto = true;
        if (bc == null) {
            bc = BillingClient.newBuilder(ctx)
                    .setListener((res, acquisti) -> {
                        if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && acquisti != null) {
                            for (Purchase p : acquisti) gestisci(p);
                        } else if (res.getResponseCode() == BillingClient.BillingResponseCode.USER_CANCELED) {
                            avvisa("annullata", null);
                        } else {
                            avvisa("errore", null);
                        }
                    })
                    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                    .build();
        }
        bc.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(@NonNull BillingResult r) {
                connetto = false;
                List<Runnable> l = new ArrayList<>(inAttesa);
                inAttesa.clear();
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) {
                    for (Runnable x : l) x.run();
                    recupera();
                } else {
                    avvisa("non_disponibile", null);
                }
            }
            @Override public void onBillingServiceDisconnected() { connetto = false; }
        });
    }

    /** Un acquisto pagato si consuma (conferma); uno "in attesa" (es. contanti in negozio) si conferma più avanti. */
    private void gestisci(Purchase p) {
        String id = p.getProducts().isEmpty() ? null : p.getProducts().get(0);
        if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) { avvisa("attesa", id); return; }
        if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) return;
        bc.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), (r, token) -> {
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) avvisa("grazie", id, p.getOrderId());
        });
    }

    /** Acquisti completati mentre l'app era chiusa (o pagamenti in attesa diventati validi). */
    private void recupera() {
        bc.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (r, l) -> {
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && l != null) for (Purchase p : l) gestisci(p);
        });
    }

    /** Prezzi in valuta locale, letti da Play. */
    void prodotti(Consumer<JSArray> fatto) {
        connesso(() -> {
            List<QueryProductDetailsParams.Product> l = new ArrayList<>();
            for (String id : PRODOTTI) l.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
            bc.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(l).build(), (r, ris) -> {
                JSArray a = new JSArray();
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK && ris != null) {
                    for (ProductDetails pd : ris.getProductDetailsList()) {
                        dettagli.put(pd.getProductId(), pd);
                        JSObject o = new JSObject();
                        o.put("id", pd.getProductId());
                        o.put("titolo", pd.getName());
                        ProductDetails.OneTimePurchaseOfferDetails of = pd.getOneTimePurchaseOfferDetails();
                        o.put("prezzo", of != null ? of.getFormattedPrice() : "");
                        a.put(o);
                    }
                }
                fatto.accept(a);
            });
        });
    }

    void compra(Activity att, String id, Consumer<Boolean> avviato) {
        connesso(() -> {
            ProductDetails pd = dettagli.get(id);
            if (pd == null || att == null) { avviato.accept(false); return; }
            BillingFlowParams fp = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(Collections.singletonList(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(pd).build()))
                    .build();
            att.runOnUiThread(() -> {
                BillingResult r = bc.launchBillingFlow(att, fp);
                avviato.accept(r.getResponseCode() == BillingClient.BillingResponseCode.OK);
            });
        });
    }
}
