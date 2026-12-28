# BecheDaw — server ⚙️

### Scalable REST API for BecheDaw Marketplace

## 📌 Project Description

The BecheDaw backend is a RESTful API application built with Node.js, Express.js, and MongoDB.

It follows a Modular Pattern Architecture to organize application features into independent modules, improving code maintainability, scalability, and separation of concerns.

The backend handles authentication, user management, product listings, payment processing, and communication between the frontend and database.

## ✨ Key Features

### 🔐 Authentication & Authorization
- Better Auth integration.
- Email and password authentication.
- Google OAuth authentication.
- Role-based access control.
- Protected API endpoints.
- Buyer and seller account management.

### 👥 User Management
- User information management.
- User profile operations.
- Role management.
- Secure user-related operations.

### 📦 Product Management
- Create product listings.
- Retrieve product information.
- Update product details.
- Manage product availability.
- Handle sold product status.
- Product-related database operations.

### 💳 Payment Management
- Stripe payment integration.
- Backend payment processing.
- Payment verification.
- Payment status management.
- Checkout-related API operations.

### 🗄️ Database Management
- MongoDB integration.
- Database operations.
- Collection management.
- Data retrieval and updates.

### 🔗 API Management
- RESTful API architecture.
- Modular route organization.
- Request and response handling.
- Error handling.
- Middleware-based request processing.

## 🏗️ Architecture

### Modular Pattern Architecture

The backend follows a Modular Pattern Architecture.

Each feature is organized into separate modules to keep the application structured, maintainable, and scalable.

The architecture separates responsibilities such as routing, business logic, database operations, and request handling.

### Architecture Overview

```text
Client Request
      |
      v
   API Routes
      |
      v
  Controllers
      |
      v
   Services
      |
      v
 Database / External Services
      |
      v
   API Response
```

### Technologies Used

| Technology | Description |
|---|---|
| Node.js | JavaScript runtime |
| Express.js 5 | Backend framework |
| MongoDB 7 | NoSQL database |
| Better Auth | Authentication |
| Stripe | Payment processing |
| JOSE | JSON Web Token and JOSE utilities |
| CORS | Cross-origin request handling |
| dotenv | Environment configuration |
| Nodemon | Development server monitoring |
| JavaScript ES Modules | Modular code organization |

## 📁 Project Structure

```text
server/
├── api/
├── src/
│   ├── modules/
│   ├── config/
│   ├── middleware/
│   └── ...
├── server.js
├── package.json
└── README.md
```

*This is an architectural overview. Check the actual repository for complete module names and files.*

## ⚙️ Installation & Setup

### 1. Clone Repository

```bash
git clone https://github.com/Gyanadewan/bechedaw-server.git
cd bechedaw-server
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the backend root directory.

```env
PORT=your_port
MONGODB_URI=your_mongodb_connection_string
BETTER_AUTH_SECRET=your_auth_secret
STRIPE_SECRET_KEY=your_stripe_secret_key
FRONTEND_URL=your_frontend_url
```

Add other environment variables required by the actual backend configuration.

### 4. Run Development Server

```bash
npm run dev
```

Use the development script defined in `package.json`.

## 🔒 Security

- Environment-based credential management.
- Authentication and authorization.
- Protected backend endpoints.
- Role-based access control.
- Server-side payment verification.
- CORS configuration.

## 🚀 Deployment

The backend is deployed separately using Vercel.

Deployment configuration includes:

- MongoDB production connection.
- Better Auth production configuration.
- Stripe secret credentials.
- Frontend origin and CORS configuration.
- Production environment variables.

## 👨‍💻 Developer

**Gyana Ratan Dewan**

- GitHub: [Gyanadewan](https://github.com/Gyanadewan)
- Portfolio: gyana-dewan.vercel.app
- LinkedIn: [Gyana Dewan](https://www.linkedin.com/in/gyana-dewan-144827369/?utm_source=chatgpt.com)

## 📄 License

A modern marketplace connecting buyers and sellers through technology.