import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "../controllers/auth.controller";
import { authenticate, authorize } from "../middlewares/auth.middleware";

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Muitas tentativas de autenticação. Tente novamente em alguns minutos." },
});

router.post("/login", authLimiter, (req, res) => authController.login(req, res));
router.post("/register", authLimiter, (req, res) => authController.register(req, res));
router.post("/logout", authenticate, (req, res) => authController.logout(req, res));
router.get("/me", authenticate, (req, res) => authController.me(req, res));
router.post(
  "/attendants",
  authenticate,
  authorize("administrador", "admin"),
  (req, res) => authController.createAttendant(req, res)
);

export default router;
