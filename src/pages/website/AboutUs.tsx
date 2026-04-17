import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import TeamSection from "@/components/website/TeamSection";
import ServicesSection from "@/components/website/ServicesSection";
import hotelHeroImage from "@/assets/WhatsApp Image 2025-10-02 at 17.12.19.jpeg";
import {
  Users,
  Target,
  Eye,
  Award,
  Clock,
  Star,
  ChefHat,
  Bed,
  PartyPopper,
  MapPin,
  Calendar,
  Check,
  Building2,
  Utensils,
  Heart,
  Leaf,
  Shield,
  Lightbulb,
} from "lucide-react";

const AboutUs = () => {
  const stats = [
    { icon: Clock, label: "Years of Excellence", value: "10+" },
    { icon: Users, label: "Happy Guests", value: "50,000+" },
    { icon: Star, label: "Average Rating", value: "4.9/5" },
    { icon: Award, label: "Awards Won", value: "15+" },
  ];

  const milestones = [
    {
      year: "2016",
      event: "Meadow De Jalsa established on Bardoli–Vyara Highway",
    },
    {
      year: "2018",
      event: "Expanded luxury accommodation and signature dining",
    },
    {
      year: "2020",
      event: "Added premium event venues and banquet facilities",
    },
    { year: "2022", event: "Received 'Best Luxury Hotel' award in Gujarat" },
    {
      year: "2023",
      event: "Launched digital transformation and online services",
    },
    {
      year: "2024",
      event: "Completed eco-friendly renovation and sustainability initiatives",
    },
  ];

  const values = [
    {
      icon: Heart,
      title: "Guest-Centric Service",
      desc: "Every decision we make puts our guests' comfort and satisfaction first",
    },
    {
      icon: Leaf,
      title: "Environmental Responsibility",
      desc: "Committed to sustainable practices and eco-friendly operations",
    },
    {
      icon: Shield,
      title: "Quality Assurance",
      desc: "Uncompromising standards in food, service, and accommodation",
    },
    {
      icon: Lightbulb,
      title: "Innovation",
      desc: "Continuously evolving to exceed expectations and embrace new trends",
    },
  ];

  return (
    <div className="w-full max-w-full overflow-hidden">
      {/* Hero Section */}
      <section className="relative w-full overflow-hidden">
        <div className="relative h-[75vh] sm:h-[80vh] lg:h-[85vh] w-full overflow-hidden">
          {/* Background Image */}
          <motion.img
            initial={{ scale: 1.2, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            className="absolute inset-0 w-full h-full object-cover"
            src="/about.jpeg"
            alt="Meadow De Jalsa Property"
          />
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.5, delay: 0.3 }}
            className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/40 to-black/70"
          />
          
          {/* Content */}
          <div className="relative z-10 h-full flex items-center">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 w-full">
              <div className="text-center space-y-6 sm:space-y-8">
                {/* Badge */}
                <motion.div
                  initial={{ y: 40, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.8, delay: 1, ease: "easeOut" }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/15 backdrop-blur-md ring-1 ring-white/25 shadow-lg"
                >
                  <Building2 className="w-4 h-4 text-amber-300" />
                  <span className="text-white/95 text-sm font-medium tracking-wide">
                    Our Story Since 2016
                  </span>
                </motion.div>
                
                {/* Main Heading */}
                <motion.h1
                  initial={{ y: 50, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 1, delay: 1.2, ease: "easeOut" }}
                  className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold leading-[0.95] tracking-tight text-white"
                  style={{ fontFamily: "'Cormorant Garamond', serif" }}
                >
                  About{" "}
                  <span className="text-transparent bg-gradient-to-r from-amber-300 to-amber-500 bg-clip-text">
                    Meadow De Jalsa
                  </span>
                </motion.h1>
                
                {/* Subtitle */}
                <motion.p
                  initial={{ y: 30, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.8, delay: 1.4, ease: "easeOut" }}
                  className="text-lg sm:text-xl md:text-2xl text-white/90 leading-relaxed max-w-4xl mx-auto font-light"
                >
                  A decade of luxury hospitality, culinary excellence, and
                  <br className="hidden sm:block" />
                  memorable experiences on the Bardoli–Vyara Highway
                </motion.p>
                
                {/* CTA Button */}
                <motion.div
                  initial={{ y: 30, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.8, delay: 1.6, ease: "easeOut" }}
                  className="pt-4"
                >
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-white font-semibold text-lg hover:from-amber-600 hover:to-amber-700 transform hover:scale-105 transition-all duration-300 shadow-xl hover:shadow-2xl"
                  >
                    <Calendar className="w-5 h-5" />
                    Visit Us Today
                  </Link>
                </motion.div>
              </div>
            </div>
          </div>
          
          {/* Decorative Elements */}
          <motion.div
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 0.1, scale: 1 }}
            transition={{ duration: 2, delay: 2 }}
            className="absolute top-20 left-10 w-32 h-32 rounded-full bg-white/10 blur-3xl"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0 }}
            animate={{ opacity: 0.1, scale: 1 }}
            transition={{ duration: 2, delay: 2.2 }}
            className="absolute bottom-20 right-10 w-40 h-40 rounded-full bg-amber-300/20 blur-3xl"
          />
        </div>
      </section>

      {/* Stats Section */}
      <section className="bg-white border-b border-slate-200 w-full overflow-hidden">
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          viewport={{ once: true }}
          className="mx-auto max-w-7xl px-3 sm:px-4 md:px-6 lg:px-8 py-12 sm:py-16 w-full"
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-8 w-full">
            {stats.map((stat, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30, scale: 0.9 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: 0.6,
                  delay: index * 0.1,
                  ease: "easeOut",
                }}
                viewport={{ once: true }}
                whileHover={{ y: -5, scale: 1.05 }}
                className="text-center min-w-0 w-full"
              >
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  whileInView={{ scale: 1, rotate: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: 0.3 + index * 0.1,
                    ease: "easeOut",
                  }}
                  viewport={{ once: true }}
                  whileHover={{ rotate: 360, scale: 1.1 }}
                  className="h-10 w-10 sm:h-12 sm:w-12 rounded-lg bg-emerald-50 text-emerald-900 grid place-items-center mx-auto mb-3 sm:mb-4"
                >
                  <stat.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                </motion.div>
                <div className="text-xl sm:text-2xl lg:text-3xl font-semibold text-emerald-950 mb-1 sm:mb-2">
                  {stat.value}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 font-medium leading-tight">
                  {stat.label}
                </p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Our Story */}
      <section className="bg-slate-50 w-full overflow-hidden">
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          viewport={{ once: true }}
          className="mx-auto max-w-7xl px-3 sm:px-4 md:px-6 lg:px-8 py-12 sm:py-16 w-full"
        >
          <div className="grid lg:grid-cols-2 gap-8 sm:gap-10 lg:gap-12 items-center w-full">
            <motion.div
              initial={{ opacity: 0, x: -50 }}
              whileInView={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.2, ease: "easeOut" }}
              viewport={{ once: true }}
              className="w-full min-w-0"
            >
              <h2
                className="text-2xl sm:text-3xl md:text-4xl tracking-tight text-emerald-950 font-semibold mb-4 sm:mb-6"
                style={{ fontFamily: "'Cormorant Garamond', serif" }}
              >
                Our <span className="text-amber-600">Journey</span>
              </h2>
              <div className="space-y-4 sm:space-y-6 text-slate-600">
                <p className="text-sm sm:text-base lg:text-lg leading-relaxed">
                  Meadow De Jalsa began as a vision to create a luxury
                  hospitality destination that seamlessly blends modern comfort
                  with traditional warmth. Located strategically on the1
                  Bardoli–Vyara Highway, we've become a preferred choice for
                  discerning travelers and event hosts.
                </p>
                <p className="text-sm sm:text-base leading-relaxed">
                  Our commitment to excellence extends beyond accommodation to
                  encompass world-class dining, state-of-the-art event
                  facilities, and personalized service that creates lasting
                  memories. Every detail is carefully curated to exceed
                  expectations.
                </p>
                <p className="text-sm sm:text-base leading-relaxed">
                  Today, we stand as a testament to the power of vision,
                  dedication, and unwavering commitment to quality. We continue
                  to evolve while staying true to our core values of
                  hospitality, sustainability, and community engagement.
                </p>
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 50, scale: 0.9 }}
              whileInView={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.4, ease: "easeOut" }}
              viewport={{ once: true }}
              whileHover={{ scale: 1.02 }}
              className="relative w-full min-w-0"
            >
              <motion.img
                whileHover={{ scale: 1.05 }}
                transition={{ duration: 0.4 }}
                src="https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?q=80&w=1600&auto=format&fit=crop"
                alt="Hotel Interior"
                className="w-full h-64 sm:h-80 lg:h-96 object-cover rounded-2xl ring-1 ring-slate-200"
              />
            </motion.div>
          </div>
        </motion.div>
      </section>

      {/* Mission, Vision, Values */}
      <section className="bg-white w-full overflow-hidden">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 md:px-6 lg:px-8 py-12 sm:py-16 w-full">
          <div className="text-center mb-8 sm:mb-12">
            <h2
              className="text-2xl sm:text-3xl md:text-4xl tracking-tight text-emerald-950 font-semibold"
              style={{ fontFamily: "'Cormorant Garamond', serif" }}
            >
              Our Foundation
            </h2>
            <p className="mt-2 sm:mt-3 text-sm sm:text-base text-slate-600 max-w-2xl mx-auto px-4 sm:px-0">
              The principles that guide everything we do at Meadow De Jalsa
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-4 sm:gap-6 lg:gap-8 mb-8 sm:mb-12 w-full">
            <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 lg:p-8 ring-1 ring-slate-200 hover:ring-emerald-300 hover:shadow-lg transition-all duration-300 w-full min-w-0">
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-lg bg-emerald-50 text-emerald-900 grid place-items-center mb-4 sm:mb-6">
                <Target className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-emerald-950 mb-3 sm:mb-4">
                Our Mission
              </h3>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                To provide exceptional hospitality experiences through luxury
                accommodation, world-class dining, and memorable events while
                fostering sustainable practices and community engagement.
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 sm:p-6 lg:p-8 ring-1 ring-slate-200 hover:ring-emerald-300 hover:shadow-lg transition-all duration-300 w-full min-w-0">
              <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-lg bg-emerald-50 text-emerald-900 grid place-items-center mb-4 sm:mb-6">
                <Eye className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h3 className="text-lg sm:text-xl font-semibold text-emerald-950 mb-3 sm:mb-4">
                Our Vision
              </h3>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                To be Gujarat's premier luxury hospitality destination,
                recognized for our commitment to excellence, innovation, and
                creating unforgettable experiences for every guest.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 w-full">
            {values.map((value, index) => (
              <div
                key={index}
                className="text-center p-4 sm:p-6 rounded-xl ring-1 ring-slate-200 hover:ring-emerald-300 hover:shadow-lg transition-all duration-300 w-full min-w-0"
              >
                <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-lg bg-emerald-50 text-emerald-900 grid place-items-center mx-auto mb-3 sm:mb-4">
                  <value.icon className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <h4 className="text-sm sm:text-base font-semibold text-emerald-950 mb-2">
                  {value.title}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {value.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Timeline */}
      {/* <section className="bg-emerald-950">
        <motion.div 
          initial={{ opacity: 0, y: 50 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          viewport={{ once: true }}
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16"
        >
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.2 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <h2 className="text-3xl sm:text-4xl tracking-tight text-white font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>Our Journey Through Time</h2>
            <p className="mt-3 text-white/85 max-w-2xl mx-auto">
              Key milestones that shaped Meadow De Jalsa into what it is today
            </p>
          </motion.div>

          <div className="max-w-4xl mx-auto">
            <div className="space-y-8">
              {milestones.map((milestone, index) => (
                <motion.div 
                  key={index} 
                  initial={{ opacity: 0, x: index % 2 === 0 ? -50 : 50, scale: 0.9 }}
                  whileInView={{ opacity: 1, x: 0, scale: 1 }}
                  transition={{ duration: 0.7, delay: index * 0.1, ease: "easeOut" }}
                  viewport={{ once: true }}
                  whileHover={{ scale: 1.02, x: 5 }}
                  className="flex items-start gap-6"
                >
                  <motion.div 
                    initial={{ scale: 0, rotate: -180 }}
                    whileInView={{ scale: 1, rotate: 0 }}
                    transition={{ duration: 0.5, delay: 0.3 + (index * 0.1) }}
                    viewport={{ once: true }}
                    whileHover={{ scale: 1.1, rotate: 360 }}
                    className="flex-shrink-0"
                  >
                    <div className="w-12 h-12 bg-amber-400 rounded-full flex items-center justify-center text-emerald-950 font-bold text-sm">
                      {milestone.year.slice(-2)}
                    </div>
                  </motion.div>
                  <motion.div 
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.4 + (index * 0.1) }}
                    viewport={{ once: true }}
                    whileHover={{ y: -2 }}
                    className="bg-white/5 ring-1 ring-white/10 rounded-2xl p-6 flex-1 hover:bg-white/10 hover:ring-white/20 transition-all duration-300"
                  >
                    <motion.h4 
                      initial={{ opacity: 0, x: -20 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.4, delay: 0.5 + (index * 0.1) }}
                      viewport={{ once: true }}
                      className="text-lg font-semibold text-white mb-2"
                    >
                      {milestone.year}
                    </motion.h4>
                    <motion.p 
                      initial={{ opacity: 0, x: -15 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.4, delay: 0.6 + (index * 0.1) }}
                      viewport={{ once: true }}
                      className="text-white/85"
                    >
                      {milestone.event}
                    </motion.p>
                  </motion.div>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      </section> */}

      {/* Team Section */}
      {/* <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        viewport={{ once: true }}
      >
        <TeamSection />
      </motion.div> */}

      {/* Services Overview */}
      <div className="w-full overflow-hidden">
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          viewport={{ once: true }}
        >
          <ServicesSection />
        </motion.div>
      </div>

      {/* Location */}
      {/* <section className="bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl tracking-tight text-emerald-950 font-semibold" style={{ fontFamily: "'Cormorant Garamond', serif" }}>Find Us</h2>
            <p className="mt-3 text-slate-600">
              Conveniently located on the Bardoli–Vyara Highway
            </p>
          </div>
          
          <div className="max-w-2xl mx-auto bg-white rounded-2xl p-8 ring-1 ring-slate-200">
            <div className="text-center">
              <div className="h-12 w-12 rounded-lg bg-emerald-50 text-emerald-900 grid place-items-center mx-auto mb-6">
                <MapPin className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-semibold text-emerald-950 mb-4">Our Location</h3>
              <p className="text-lg text-slate-700 mb-6">
                Bardoli–Vyara Highway<br />
                Bardoli, Gujarat 394601
              </p>
              <div className="grid sm:grid-cols-3 gap-4 text-sm text-slate-600">
                <div className="flex items-center justify-center gap-2">
                  <span>📞</span>
                  <span>+91 87400-27008</span>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <span>⏰</span>
                  <span>24/7 Service</span>
                </div>
                <div className="flex items-center justify-center gap-2">
                  <span>🚗</span>
                  <span>Ample Parking</span>
                </div>
              </div>
              <div className="mt-8">
                <Link to="/contact" className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] text-white bg-emerald-900 hover:bg-emerald-800 transition">
                  <Calendar className="w-4 h-4" />
                  Get Directions
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section> */}
    </div>
  );
};

export default AboutUs;
