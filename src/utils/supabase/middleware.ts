import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { loadUserProfile } from "@/lib/auth/getUserProfile";

const isVercel = Boolean(process.env.VERCEL || process.env.NEXT_PUBLIC_VERCEL_ENV);
if (typeof window === "undefined" && !isVercel) {
  const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  if (proxyUrl) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ProxyAgent, setGlobalDispatcher } = require("undici");
      setGlobalDispatcher(new ProxyAgent(proxyUrl));
    } catch {
      // Ignore if running in edge runtime without undici
    }
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const createClient = (request: NextRequest) => {
  // Create an unmodified response
  let supabaseResponse = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  const supabase = createServerClient(
    supabaseUrl!,
    supabaseKey!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    },
  );

  return { supabase, response: supabaseResponse };
};

const PUBLIC_READ_API_PREFIXES = [
  "/api/inscritos-esfm",
  "/api/pertinencia",
  "/api/sie-deficit-global",
  "/api/egresados-proyeccion",
  "/api/especialidad-deficit",
  "/api/materia-deficit",
  "/api/balance-demanda",
];

export const updateSession = async (request: NextRequest) => {
  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith("/api/");
  const isLoginRoute = pathname === "/login";
  const isPublicHome = pathname === "/" || pathname.startsWith("/geo/");
  const isPublicReadApi =
    request.method === "GET" &&
    PUBLIC_READ_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  const hasAuthCookie = request.cookies
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (!hasAuthCookie) {
    if (isLoginRoute || isPublicHome || isPublicReadApi) {
      return NextResponse.next();
    }
    if (isApiRoute) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const { supabase, response } = createClient(request);

  // Lectura rápida de sesión desde cookie; solo consulta remota si es ruta admin/mutación
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    if (isLoginRoute || isPublicHome || isPublicReadApi) {
      return response;
    }
    if (isApiRoute) {
      return NextResponse.json({ error: "No autenticado" }, { status: 401 });
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isLoginRoute) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return NextResponse.redirect(homeUrl);
  }

  const isAdminPage = pathname.startsWith("/admin");
  const isAdminApi = pathname.startsWith("/api/admin");
  const isConfigMutation =
    pathname.startsWith("/api/configuracion") && request.method !== "GET";

  if (isAdminPage || isAdminApi || isConfigMutation) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      if (isApiRoute) {
        return NextResponse.json({ error: "No autenticado" }, { status: 401 });
      }
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      return NextResponse.redirect(loginUrl);
    }
    const profile = await loadUserProfile(supabase, user);
    if (!profile.activo || profile.rol !== "administrador") {
      if (isApiRoute) {
        return NextResponse.json(
          { error: "Acceso restringido a administradores" },
          { status: 403 }
        );
      }
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = "/";
      homeUrl.search = "";
      return NextResponse.redirect(homeUrl);
    }
  }

  return response;
};
