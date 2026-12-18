# Script Name: pe_plot_utils.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Bland-Altman, scatter and error-by-grade figures for the PocketEcho validation.
#
# Assumes load_libraries.R has been sourced by the calling script

#' House ggplot theme.
#'
#' @param base_size Base font size.
#' @return ggplot2 theme.
pe_theme <- function(base_size = 11) {
  ggplot2::theme_classic(base_size = base_size) +
    ggplot2::theme(plot.title = ggplot2::element_text(hjust = 0.5), legend.position = "bottom")
}

#' Bland-Altman plot of test minus reference against their mean.
#'
#' @param data Tibble with test and reference columns.
#' @param x Test column name.
#' @param y Reference column name.
#' @param title Plot title.
#' @return ggplot object.
plot_bland_altman <- function(data, x, y, title) {
  d <- dplyr::filter(data, is.finite(.data[[x]]), is.finite(.data[[y]])) |>
    dplyr::mutate(avg = (.data[[x]] + .data[[y]]) / 2, diff = .data[[x]] - .data[[y]])
  bias <- mean(d$diff); s <- stats::sd(d$diff)
  ggplot2::ggplot(d, ggplot2::aes(avg, diff)) +
    ggplot2::geom_point(alpha = 0.45, size = 1.4, color = pe_palette()[["app"]]) +
    ggplot2::geom_hline(yintercept = bias, color = pe_palette()[["neutral"]]) +
    ggplot2::geom_hline(yintercept = bias + c(-1.96, 1.96) * s, linetype = "dashed", color = pe_palette()[["neutral"]]) +
    ggplot2::geom_hline(yintercept = 0, color = pe_palette()[["reference"]], linewidth = 0.3) +
    ggplot2::labs(title = title, x = "Mean of the two EF values (%)", y = "Difference (%)", color = NULL) +
    pe_theme()
}

#' Scatter of test against reference with the identity line.
#'
#' @param data Tibble.
#' @param x Test column name.
#' @param y Reference column name.
#' @param title Plot title.
#' @return ggplot object.
plot_scatter <- function(data, x, y, title) {
  d <- dplyr::filter(data, is.finite(.data[[x]]), is.finite(.data[[y]]))
  ggplot2::ggplot(d, ggplot2::aes(.data[[y]], .data[[x]])) +
    ggplot2::geom_abline(color = pe_palette()[["reference"]]) +
    ggplot2::geom_point(alpha = 0.45, size = 1.4, color = pe_palette()[["app"]]) +
    ggplot2::coord_equal(xlim = c(0, 100), ylim = c(0, 100)) +
    ggplot2::labs(title = title, x = "Reference EF (%)", y = "PocketEcho EF (%)", color = NULL) +
    pe_theme()
}

#' Absolute error by the app's quality grade.
#'
#' @param data Joined tibble.
#' @return ggplot object.
plot_error_by_grade <- function(data) {
  d <- dplyr::filter(data, has_ef)
  ggplot2::ggplot(d, ggplot2::aes(grade, abs_err, color = grade)) +
    ggplot2::geom_boxplot(outlier.shape = NA) +
    ggplot2::geom_jitter(width = 0.15, alpha = 0.35, size = 1) +
    ggplot2::scale_color_manual(values = pe_palette()[c("green", "yellow", "red", "neutral")],
                                breaks = c("green", "yellow", "red", "none"), guide = "none") +
    ggplot2::labs(title = "Absolute error by quality grade", x = "PocketEcho grade", y = "|App - reference| (EF points)") +
    pe_theme()
}

#' Save a ggplot as PNG and optionally PDF.
#'
#' @param plot ggplot object.
#' @param path PNG path.
#' @param width Width in inches.
#' @param height Height in inches.
#' @param pdf Also write a PDF beside it.
#' @return Invisibly the path.
save_plot <- function(plot, path, width, height, pdf = TRUE) {
  ggplot2::ggsave(path, plot = plot, width = width, height = height, dpi = 300)
  if (pdf) ggplot2::ggsave(sub("\\.png$", ".pdf", path), plot = plot, width = width, height = height)
  invisible(path)
}
