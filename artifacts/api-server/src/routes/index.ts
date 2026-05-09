import { Router, type IRouter } from "express";
import { authMiddleware } from "../middlewares/auth.js";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import companiesRouter from "./companies.js";
import offersRouter from "./offers.js";
import usersRouter from "./users.js";
import nfcRouter from "./nfc.js";
import adminRouter from "./admin.js";

const router: IRouter = Router();

router.use(authMiddleware);

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/companies", companiesRouter);
router.use("/offers", offersRouter);
router.use("/users", usersRouter);
router.use("/nfc", nfcRouter);
router.use("/admin", adminRouter);

export default router;
