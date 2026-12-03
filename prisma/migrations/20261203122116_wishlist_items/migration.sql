-- CreateTable
CREATE TABLE "WishlistItem" (
    "shop" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "productHandle" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("shop", "customerId", "productHandle")
);
