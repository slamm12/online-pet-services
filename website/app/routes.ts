import { index, layout, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),

  // Customers, who have no login
  route("book", "routes/book.tsx"),
  route("book/new", "routes/book.new.tsx"),
  route("book/call", "routes/book.call.tsx"),
  route("booking/:token", "routes/booking.tsx"),

  // Logging in
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("new-password", "routes/new-password.tsx"),

  // Owners and staff
  layout("routes/staff.tsx", [
    route("branches", "routes/branches.tsx"),
    route("calendar/:branch", "routes/calendar.tsx"),
    route("calendar/:branch/add", "routes/calendar.add.tsx"),
    route("calendar/:branch/block", "routes/calendar.block.tsx"),
    route("visit/:id", "routes/visit.tsx"),
  ]),

  route("webhooks/paymongo", "routes/webhooks.paymongo.ts"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
