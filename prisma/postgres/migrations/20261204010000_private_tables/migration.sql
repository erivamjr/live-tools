ALTER TABLE "livesession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "liveevent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "manualgift" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "livesession", "liveevent", "manualgift" FROM anon, authenticated;
