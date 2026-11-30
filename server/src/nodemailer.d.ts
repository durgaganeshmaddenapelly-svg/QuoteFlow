declare module 'nodemailer' {
  const nodemailer: {
    createTransport(options: any): {
      sendMail(message: any): Promise<any>;
    };
  };
  export default nodemailer;
}
