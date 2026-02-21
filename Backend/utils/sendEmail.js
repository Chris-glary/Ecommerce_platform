const sendEmail = async (options) => {
  // Implement with nodemailer or any email service
  console.log('Email sent to:', options.email);
  console.log('Subject:', options.subject);
  console.log('Message:', options.message);
};

module.exports = sendEmail;