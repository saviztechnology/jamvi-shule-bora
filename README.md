# Jamvi Shule Bora

**A Web-Based School Management System**

Jamvi Shule Bora is a web-based School Management System designed to simplify and improve academic, administrative, and financial operations in educational institutions.

The platform provides centralized tools for managing students, teachers, staff, academic activities, school finances, and daily administrative operations.

## Application Screenshots

Explore the Jamvi Shule Bora application interface and its main management modules.

### Main Dashboard
![Jamvi Shule Bora Dashboard](screenshots/01-dashboard.png)

### Student Management
![Student Management](screenshots/02-students.jpg)

### Academic Management
![Academic Management](screenshots/03-academic.jpg)

### Financial Management
![Financial Management](screenshots/04-finance.jpg)

### Reports
![School Reports](screenshots/05-reports.jpg)


## Key Features

### Academic Management

- Student Management
- Teacher Management
- Staff Management
- Classes and Subjects Management
- Examination Management
- Academic Results Management
- Attendance Management
- Timetable Management

### Financial Management

- School Fees Management
- Payments and Receipts
- Income and Expense Tracking
- Outstanding Fees Management
- Financial Reports
- Accounting and Journal Management

### Human Resource Management

- Staff Records
- Payroll Management
- Salary Structures
- Payroll Deductions
- Payslip Generation

### Communication and Administration

- Parent Portal
- Announcements
- Messages and Notifications
- User Management
- Role-Based Access Control
- School Reports and Dashboard

## Technology Stack

| Technology     | Purpose                                   |
| -------------- | ----------------------------------------- |
| Next.js 16     | Web application framework                 |
| React 19       | User interface                            |
| TypeScript     | Type-safe development                     |
| Supabase       | Backend services and database integration |
| Tailwind CSS 4 | UI styling                                |

## Project Structure

```text
jamvi-shule-bora/
├── web/
│   ├── src/
│   │   ├── app/
│   │   │   ├── api/
│   │   │   └── dashboard/
│   │   └── lib/
│   ├── public/
│   ├── package.json
│   └── .env.example
├── README.md
└── .gitignore
```

## Getting Started

### Prerequisites

- Node.js
- npm
- A configured Supabase project

### Installation

Clone the repository:

```bash
git clone YOUR_REPOSITORY_URL
```

Navigate to the web application:

```bash
cd jamvi-shule-bora/web
```

Install dependencies:

```bash
npm install
```

### Environment Configuration

Create a `.env.local` file inside the `web` directory using `.env.example` as a reference.

Configure the required Supabase environment variables:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
```

**Important:** Keep secret keys private. Never commit `.env.local` or expose the Supabase service role key in client-side code.

### Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build

```bash
npm run build
```

### Run Linter

```bash
npm run lint
```

## Project Status

**Active Development**

The application is under active development, with academic, administrative, financial, and human resource management modules.

## Developer

**Thobias John Mabula**

Junior Full-Stack Developer

- GitHub: [saviztechnology](https://github.com/saviztechnology)
- Email: [thobiasmabula376@yahoo.com](mailto\:thobiasmabula376@yahoo.com)

---

*Jamvi Shule Bora — Simplifying School Management Through Technology.*
